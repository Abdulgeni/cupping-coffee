'use client';

import {
  GradeSchema,
  gradeName,
  harvestName,
  type Lot,
  LotFieldsSchema,
  type Process,
  ProcessSchema,
} from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { type FormEvent, useRef, useState } from 'react';
import { problem, send } from '@/lib/send';
import { PROCESSES } from '@/lib/words';
import { Field } from './field';

const REGIONS = [
  'Yirgacheffe',
  'Sidama',
  'Guji',
  'Limu',
  'Jimma',
  'Nekemte',
  'Harar',
  'Kaffa',
  'Bench Maji',
  'West Arsi',
];
const YEARS = 6;

/** Makes a new lot, or changes the one that is given. */
export function LotForm({ lot, harvestNow }: { lot?: Lot; harvestNow: number }) {
  const router = useRouter();
  // The same new lot keeps its id when it is sent again after a lost answer.
  const newId = useRef('');
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const years = [...Array(YEARS).keys()].map((ago) => harvestNow - ago);
  if (lot?.harvest != null && !years.includes(lot.harvest)) years.push(lot.harvest);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '');
    const number = (name: string) => (text(name) === '' ? null : Number(text(name)));
    const fields = LotFieldsSchema.safeParse({
      name: text('name'),
      region: text('region'),
      place: text('place'),
      station: text('station'),
      process: text('process') as Process,
      variety: text('variety'),
      altitudeFrom: number('altitudeFrom'),
      altitudeTo: number('altitudeTo'),
      harvest: number('harvest'),
      grade: text('grade') || null,
      bags: number('bags'),
      bagKg: number('bagKg'),
      moisture: number('moisture'),
      reference: text('reference'),
      remarks: text('remarks'),
    });
    if (!fields.success) {
      const isAltitude = fields.error.issues[0]?.path[0] === 'altitudeTo';
      const error = isAltitude
        ? 'Put the lower altitude first, and the higher one second.'
        : 'Something is not right. Check the name and the numbers.';
      return setState({ busy: false, error });
    }
    setState({ busy: true });
    newId.current ||= crypto.randomUUID();
    const id = lot?.id ?? newId.current;
    const answer = lot
      ? await send('PUT', `/v1/lots/${id}`, fields.data)
      : await send('POST', '/v1/lots', { id, lot: fields.data });
    if (!answer.ok) return setState({ busy: false, error: problem(answer.status) });
    router.push(`/lots/${id}`);
    router.refresh();
  };

  return (
    <form className="lot-form" onSubmit={submit}>
      <p className="hint">Only the name is needed. Fill in the rest when you know it.</p>
      <section>
        <h2>The coffee</h2>
        <div className="lot-fields">
          <Field
            id="name"
            label="Name"
            defaultValue={lot?.name}
            placeholder="Kochere Hafursa"
            maxLength={80}
            required
          />
          <Field
            id="region"
            label="Region"
            defaultValue={lot?.region}
            list="regions"
            hint="The name that buyers know"
            maxLength={80}
          />
          <datalist id="regions">
            {REGIONS.map((region) => (
              <option key={region} value={region} />
            ))}
          </datalist>
          <div className="field">
            <label htmlFor="process">Process</label>
            <select id="process" name="process" defaultValue={lot?.process ?? 'washed'}>
              {ProcessSchema.options.map((process) => (
                <option key={process} value={process}>
                  {PROCESSES[process]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="grade">Grade</label>
            <select id="grade" name="grade" defaultValue={lot?.grade ?? ''}>
              <option value="">Not known yet</option>
              {GradeSchema.options.map((grade) => (
                <option key={grade} value={grade}>
                  {gradeName(grade)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="harvest">Harvest</label>
            <select
              id="harvest"
              name="harvest"
              defaultValue={lot ? (lot.harvest ?? '') : harvestNow}
            >
              <option value="">Not known yet</option>
              {years.map((year) => (
                <option key={year} value={year}>
                  {harvestName(year)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>
      <section>
        <h2>Where it grew</h2>
        <div className="lot-fields">
          <Field
            id="station"
            label="Washing station or farm"
            defaultValue={lot?.station}
            maxLength={80}
          />
          <Field
            id="place"
            label="Woreda and kebele"
            defaultValue={lot?.place}
            placeholder="Kochere, Hafursa"
            maxLength={80}
          />
          <div className="pair">
            <Field
              id="altitudeFrom"
              label="Altitude from"
              type="number"
              inputMode="numeric"
              min={0}
              max={5000}
              defaultValue={lot?.altitudeFrom ?? ''}
              hint="Meters"
            />
            <Field
              id="altitudeTo"
              label="Altitude to"
              type="number"
              inputMode="numeric"
              min={0}
              max={5000}
              defaultValue={lot?.altitudeTo ?? ''}
            />
          </div>
          <Field
            id="variety"
            label="Variety"
            defaultValue={lot?.variety}
            placeholder="74110, 74112"
            maxLength={80}
          />
        </div>
      </section>
      <section>
        <h2>In the store</h2>
        <div className="lot-fields">
          <div className="pair">
            <Field
              id="bags"
              label="Bags"
              type="number"
              inputMode="numeric"
              min={0}
              max={100000}
              defaultValue={lot?.bags ?? ''}
            />
            <Field
              id="bagKg"
              label="Kilos in one bag"
              type="number"
              inputMode="decimal"
              min={1}
              max={1000}
              step="any"
              defaultValue={lot?.bagKg ?? 60}
              required
            />
          </div>
          <Field
            id="moisture"
            label="Moisture"
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="any"
            defaultValue={lot?.moisture ?? ''}
            hint="Percent"
          />
          <Field
            id="reference"
            label="Lot number"
            defaultValue={lot?.reference}
            hint="As it stands on the bags or papers"
            maxLength={40}
          />
          <div className="field wide">
            <label htmlFor="remarks">Remarks</label>
            <textarea
              id="remarks"
              name="remarks"
              rows={3}
              maxLength={500}
              defaultValue={lot?.remarks}
              aria-describedby="remarks-hint"
            />
            <small id="remarks-hint">Only judges and admins see this. It is not in the PDF.</small>
          </div>
        </div>
      </section>
      {state.error && (
        <p className="problem" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="button" disabled={state.busy}>
        {state.busy ? 'Saving\u2026' : lot ? 'Save the changes' : 'Save the lot'}
      </button>
    </form>
  );
}
