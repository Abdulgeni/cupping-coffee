import { randomUUID } from 'node:crypto';
import {
  type FormFields,
  formToProtocol,
  MAX_FORMS,
  type Member,
  type NewForm,
  type OwnForm,
  type OwnFormContent,
} from '@addis/contracts';
import { findProtocol, type Protocol, protocols } from '@addis/protocols';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { asc, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { labForm } from '../db/schema.js';
import { DB } from '../tokens.js';

type Row = typeof labForm.$inferSelect;

/** The standard forms and the lab's own, read once for one request. */
export class FormBook {
  constructor(private readonly rows: Row[]) {}

  /** One version, or the newest. A retired form stays findable for its old tables. */
  find(id: string, version?: number): Protocol | undefined {
    const standard = findProtocol(id, version);
    if (standard) return standard;
    const row = this.rows.findLast((r) => r.id === id && (!version || r.version === version));
    return row && formToProtocol(row.id, row.version, row.content);
  }

  /** The newest version of every form, retired ones too. */
  all(): Protocol[] {
    const ids = new Set([...protocols, ...this.rows].map(({ id }) => id));
    return [...ids].flatMap((id) => this.find(id) ?? []);
  }

  /** The forms that a new table can use. */
  usable(): Protocol[] {
    return this.all().filter(({ id }) => !this.isRetired(id));
  }

  isRetired(id: string): boolean {
    return this.rows.some((row) => row.id === id && row.retiredAt !== null);
  }

  /** The lab's own forms in use, newest version of each, the oldest form first. */
  own(): Row[] {
    const newest = new Map(this.rows.map((row) => [row.id, row]));
    return [...newest.values()].filter((row) => row.retiredAt === null);
  }

  versionsOf(id: string): Row[] {
    return this.rows.filter((row) => row.id === id);
  }
}

const toOwnForm = ({ id, version, content }: Row): OwnForm => ({ id, version, ...content });

/** A part keeps its id for life, and the id of a removed part is never used again. */
function numbered(
  letter: string,
  wanted: { id?: string | undefined; label: string }[],
  before: { id: string }[],
) {
  const known = new Set(before.map(({ id }) => id));
  let last = Math.max(0, ...[...known].map((id) => Number(id.slice(1))));
  return wanted.map(({ id, label }) => {
    const isKept = id !== undefined && known.delete(id);
    return { id: isKept ? id : `${letter}${++last}`, label };
  });
}

@Injectable()
export class FormsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async book(): Promise<FormBook> {
    const rows = await this.db
      .select()
      .from(labForm)
      .orderBy(
        asc(sql`min(${labForm.createdAt}) over (partition by ${labForm.id})`),
        asc(labForm.id),
        asc(labForm.version),
      );
    return new FormBook(rows);
  }

  async own(): Promise<OwnForm[]> {
    return (await this.book()).own().map(toOwnForm);
  }

  async make(input: NewForm, by: Member): Promise<OwnForm> {
    const book = await this.book();
    if (book.own().length >= MAX_FORMS) {
      throw new ConflictException(`A lab can have ${MAX_FORMS} forms of its own`);
    }
    this.checkName(book, input.name);
    const content = {
      ...input,
      parts: numbered(
        'p',
        input.parts.map(({ label }) => ({ label })),
        [],
      ),
      checks: numbered(
        'c',
        input.checks.map(({ label }) => ({ label })),
        [],
      ),
    };
    const id = `own-${randomUUID().slice(0, 13)}`;
    await this.db.insert(labForm).values({ id, version: 1, content, madeBy: by.id });
    return { id, version: 1, ...content };
  }

  /** A change is a new version. `version` says which one the person was looking at. */
  async change(id: string, input: FormFields & { version: number }, by: Member): Promise<OwnForm> {
    const book = await this.book();
    const versions = book.versionsOf(id);
    const newest = versions.at(-1);
    if (!newest || newest.retiredAt) throw new NotFoundException('This form does not exist');
    const { version, ...fields } = input;
    this.checkName(book, fields.name, id);
    const content: OwnFormContent = {
      ...fields,
      scale: newest.content.scale,
      parts: numbered(
        'p',
        fields.parts,
        versions.flatMap((row) => row.content.parts),
      ),
      checks: numbered(
        'c',
        fields.checks,
        versions.flatMap((row) => row.content.checks),
      ),
    };
    if (version !== newest.version) throw changed();
    // Saving without a change, or the same save twice, makes no new version.
    if (
      JSON.stringify(formToProtocol(id, 1, content)) ===
      JSON.stringify(formToProtocol(id, 1, newest.content))
    ) {
      return toOwnForm(newest);
    }
    const [made] = await this.db
      .insert(labForm)
      .values({ id, version: version + 1, content, madeBy: by.id })
      .onConflictDoNothing()
      .returning();
    if (!made) throw changed();
    return toOwnForm(made);
  }

  /** Old tables keep the form. New ones can no longer choose it. */
  async retire(id: string): Promise<void> {
    const gone = await this.db
      .update(labForm)
      .set({ retiredAt: new Date() })
      .where(eq(labForm.id, id))
      .returning({ id: labForm.id });
    if (gone.length === 0) throw new NotFoundException('This form does not exist');
  }

  private checkName(book: FormBook, name: string, except?: string) {
    const taken = book
      .usable()
      .some((form) => form.id !== except && form.name.toLowerCase() === name.toLowerCase());
    if (taken) throw new BadRequestException('There is already a form with this name');
  }
}

const changed = () => new ConflictException('Somebody else changed this form meanwhile');
