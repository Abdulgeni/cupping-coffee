import {
  categoryName,
  gradeName,
  harvestName,
  type LotSummary,
  type Member,
  progressOf,
  STEPS,
  stepOf,
  TABLE_KINDS,
  verdictName,
} from '@addis/contracts';
import { findNote } from '@addis/protocols';
import { Controller, Get, Inject, Param, Res, type StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentMember, Roles } from '../auth/guard.js';
import { LotsService } from '../lots/lots.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { type Cell, sendCsv } from './csv.js';

const LOT_COLUMNS: [string, (lot: LotSummary) => Cell][] = [
  ['Lot', (lot) => lot.name],
  ['Reference', (lot) => lot.reference],
  ['Region', (lot) => lot.region],
  ['Woreda and kebele', (lot) => lot.place],
  ['Station or farm', (lot) => lot.station],
  ['Process', (lot) => lot.process],
  ['Variety', (lot) => lot.variety],
  ['Altitude from (m)', (lot) => lot.altitudeFrom],
  ['Altitude to (m)', (lot) => lot.altitudeTo],
  ['Harvest', (lot) => (lot.harvest === null ? '' : harvestName(lot.harvest))],
  ['Grade', (lot) => (lot.grade === null ? '' : gradeName(lot.grade))],
  ['Bags', (lot) => lot.bags],
  ['Kg in a bag', (lot) => lot.bagKg],
  ['Moisture (%)', (lot) => lot.moisture],
  ['Full defects, category 1', (lot) => lot.green?.category1 ?? null],
  ['Full defects, category 2', (lot) => lot.green?.category2 ?? null],
  ['Blind cuppings', (lot) => lot.cuppings],
  ['Latest blind score', (lot) => round(lot.latest?.average)],
  ['Latest cupping', (lot) => dayOf(lot.latest?.revealedAt)],
  ['Flavors', (lot) => (lot.latest?.notes ?? []).map(({ id }) => flavorName(id)).join(', ')],
  ['ECX grade, calculated', (lot) => (lot.ecx ? gradeName(lot.ecx.grade) : '')],
  ['ECX points', (lot) => lot.ecx?.total ?? null],
  ['Decision', (lot) => (lot.verdict ? verdictName(lot.verdict) : '')],
  ['Next step', (lot) => nextStep(lot)],
];

const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Addis_Ababa' });
/** The day in Addis Ababa, such as 2026-12-28, which every program can sort. */
const dayOf = (iso: string | null | undefined) => (iso ? day.format(new Date(iso)) : null);
const flavorName = (id: string) => findNote(id)?.name ?? id;
const round = (score: number | null | undefined) =>
  score == null ? null : Math.round(score * 100) / 100;

function nextStep(lot: LotSummary) {
  const step = stepOf(progressOf(lot));
  return STEPS.find(({ id }) => id === step)?.name ?? '';
}

/** Tables for Excel and other programs. */
@Controller('v1')
export class SheetsController {
  constructor(
    @Inject(LotsService) private readonly lots: LotsService,
    @Inject(SessionsService) private readonly sessions: SessionsService,
  ) {}

  @Get('sheets/lots')
  @Roles('admin', 'judge')
  async store(@Res({ passthrough: true }) response: Response): Promise<StreamableFile> {
    const lots = await this.lots.all();
    const rows = lots.map((lot) => LOT_COLUMNS.map(([, read]) => read(lot)));
    return sendCsv(response, [LOT_COLUMNS.map(([name]) => name), ...rows], 'Coffee lots');
  }

  /** One row for each score, so the numbers can be checked and counted again. */
  @Get('sheets/sessions/:id')
  async results(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { name, protocol, revealedAt, kind, category } = await this.sessions.detail(id, member);
    const { coffees, cuppers } = await this.sessions.results(id, member);
    const sections = protocol.sections.filter(({ kind }) => kind === 'scale');
    const rows = coffees.flatMap((coffee) =>
      coffee.scores.map(({ cupperId, total, ratings }): Cell[] => {
        const cupper = cuppers.find((one) => one.id === cupperId);
        const { name: lot, origin, process } = coffee.identity;
        return [
          name,
          TABLE_KINDS.find(({ id }) => id === kind)?.name ?? kind,
          category ? categoryName(category) : '',
          dayOf(revealedAt),
          protocol.name,
          coffee.code,
          lot,
          origin,
          process,
          cupper?.name ?? '',
          cupper?.isBlind ? 'yes' : 'no',
          ...sections.map((section) => ratings[section.id] ?? null),
          total,
          round(coffee.average),
          coffee.notes.map((note) => `${flavorName(note.id)} ${note.count}`).join(', '),
        ];
      }),
    );
    const head = [
      ...[
        'Table',
        'Kind',
        'Category',
        'Revealed',
        'Form',
        'Code',
        'Coffee',
        'Origin',
        'Process',
        'Cupper',
      ],
      'Counted',
      ...sections.map((section) => section.label),
      ...['Score', 'Average of the counted scores', 'Flavors of the panel'],
    ];
    return sendCsv(response, [head, ...rows], `${name} scores`);
  }
}
