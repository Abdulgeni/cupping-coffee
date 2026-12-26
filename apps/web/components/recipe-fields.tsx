'use client';

import { gramsFor, type Recipe, RecipeSchema, STANDARD_RECIPE } from '@addis/contracts';
import { useEffect, useState } from 'react';
import { Field } from './field';

const KEY = 'addis:recipe';

/** A lab uses the same bowls every day, so the next table starts with the last recipe. */
export function rememberRecipe(recipe: Recipe) {
  try {
    localStorage.setItem(KEY, JSON.stringify(recipe));
  } catch {
    // A private window. The next table starts with the standard recipe.
  }
}

function lastRecipe(): Recipe {
  try {
    const saved = RecipeSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    if (saved.success) return saved.data;
  } catch {
    // Nothing is kept, or something else wrote there.
  }
  return STANDARD_RECIPE;
}

export const readRecipe = (form: FormData): Recipe => ({
  milliliters: Number(form.get('milliliters')),
  grams: Number(form.get('grams')),
  celsius: Number(form.get('celsius')),
  breakAfter: Number(form.get('breakAfter')),
});

export function RecipeFields() {
  const [recipe, setRecipe] = useState(() => textOf(STANDARD_RECIPE));
  useEffect(() => setRecipe(textOf(lastRecipe())), []);
  const set = (change: Partial<typeof recipe>) => setRecipe((old) => ({ ...old, ...change }));
  return (
    <fieldset className="recipe">
      <legend>Recipe</legend>
      <Field
        id="milliliters"
        label="One bowl holds (ml)"
        type="number"
        min={100}
        max={400}
        value={recipe.milliliters}
        onChange={({ target: { value } }) =>
          set({ milliliters: value, ...(value ? { grams: String(gramsFor(Number(value))) } : {}) })
        }
        required
      />
      <Field
        id="grams"
        label="Coffee for it (g)"
        type="number"
        min={4}
        max={30}
        step="any"
        value={recipe.grams}
        onChange={(e) => set({ grams: e.target.value })}
        required
      />
      <Field
        id="celsius"
        label={'Water (\u00b0C)'}
        type="number"
        min={80}
        max={100}
        value={recipe.celsius}
        onChange={(e) => set({ celsius: e.target.value })}
        required
      />
      <div className="field">
        <label htmlFor="breakAfter">Break after</label>
        <select
          id="breakAfter"
          name="breakAfter"
          value={recipe.breakAfter}
          onChange={(e) => set({ breakAfter: e.target.value })}
        >
          {[3, 4, 5].map((minute) => (
            <option key={minute} value={minute}>
              {minute} minutes
            </option>
          ))}
        </select>
      </div>
      <p className="hint">
        Fill a bowl to the rim to know its size. The coffee follows from it: 8.25 g for 150 ml.
      </p>
    </fieldset>
  );
}

const textOf = (recipe: Recipe) => ({
  milliliters: String(recipe.milliliters),
  grams: String(recipe.grams),
  celsius: String(recipe.celsius),
  breakAfter: String(recipe.breakAfter),
});
