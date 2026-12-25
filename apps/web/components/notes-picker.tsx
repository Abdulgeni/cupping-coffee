'use client';

import { findNote, flavorFamilies, MAX_NOTES } from '@addis/protocols';
import { type ReactNode, useState } from 'react';

type Props = { notes: string[]; onChange: (notes: string[]) => void; bowl: ReactNode };

export function NotesPicker({ notes, onChange, bowl }: Props) {
  const [familyId, setFamilyId] = useState(flavorFamilies[0]?.id);
  const family = flavorFamilies.find((f) => f.id === familyId);
  const isFull = notes.length >= MAX_NOTES;
  const toggle = (id: string) =>
    onChange(notes.includes(id) ? notes.filter((n) => n !== id) : [...notes, id]);

  return (
    <section className="notes" id="notes" aria-label="Flavor notes">
      <div className="notes-bowl">
        {bowl}
        <div className="notes-chosen">
          {notes.length === 0 && (
            <p>Choose up to {MAX_NOTES} flavors. Each one colors the crema.</p>
          )}
          {notes.map((id) => {
            const note = findNote(id);
            return (
              <button key={id} type="button" onClick={() => toggle(id)}>
                <i style={{ background: note?.color }} />
                <span className="sr">Remove </span>
                {note?.name}
                <span aria-hidden="true">{'\u00d7'}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="notes-families">
        {flavorFamilies.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={f.id === familyId}
            onClick={() => setFamilyId(f.id)}
          >
            <i style={{ background: f.color }} />
            {f.name}
          </button>
        ))}
      </div>
      <div className="notes-words">
        {family?.notes.map((note) => {
          const isChosen = notes.includes(note.id);
          return (
            <button
              key={note.id}
              type="button"
              aria-pressed={isChosen}
              disabled={isFull && !isChosen}
              onClick={() => toggle(note.id)}
            >
              {note.name}
            </button>
          );
        })}
        {isFull && <p>That is {MAX_NOTES}. Remove one to add another.</p>}
      </div>
    </section>
  );
}
