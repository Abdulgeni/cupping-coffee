import 'dart:io';

import 'package:addis_cupping/core/api.dart';
import 'package:addis_cupping/core/recipe.dart';
import 'package:addis_cupping/core/table_clock.dart';
import 'package:clock/clock.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'helpers.dart';

final now = DateTime.utc(2026, 12, 26, 9);
DateTime? at(Object? poured) =>
    poured == null ? null : now.add(Duration(milliseconds: poured as int));

void main() {
  // The website runs the same cases, so the phone and the laptop cannot disagree.
  final cases = readJson('../../packages/contracts/test/clock.json') as Json;
  final recipe = Recipe.fromJson(cases['recipe'] as Json);
  List<Json> rows(String name) => (cases[name] as List<dynamic>).cast<Json>();

  for (final row in rows('coffees')) {
    test('a coffee is ${row['stage']}, poured at ${row['poured']}', () {
      final clock = coffeeClock(recipe, at(row['poured']), now);
      expect((clock.stage.name, clock.left.inMilliseconds), (row['stage'], row['left']));
    });
  }

  const names = {
    'smell': StepKind.smell,
    'pour': StepKind.pour,
    'break': StepKind.breakCrust,
    'waitToBreak': StepKind.waitToBreak,
    'waitToTaste': StepKind.waitToTaste,
    'taste': StepKind.taste,
    'cold': StepKind.cold,
  };
  for (final row in rows('tables')) {
    test('a table: ${row['name']}', () {
      final table = [
        for (final (i, poured) in (row['poured'] as List<dynamic>).indexed)
          (id: '$i', code: '$i', pouredAt: at(poured)),
      ];
      final step = tableStep(recipe, table, now);
      expect(step.what, names[row['what']]);
      expect(step.ids, row['ids']);
      expect(step.left.inMilliseconds, row['left']);
    });
  }

  group('a recipe that is typed', () {
    test('gives every bowl the same strength', () {
      final draft = RecipeDraft.of(Recipe.standard)..setBowl('240');
      expect(draft.grams, '13.2');
      expect('${draft.recipe}', '13.2 g of coffee for 240 ml of water at 93 \u00b0C');
    });

    test('can have a comma, and says what is wrong', () {
      final draft = RecipeDraft.of(Recipe.standard)..grams = '8,5';
      expect((draft.missing, draft.recipe.grams), (null, 8.5));
      draft.celsius = '60';
      expect(draft.missing, 'The water has 80 to 100 \u00b0C.');
      draft.setBowl('');
      expect(draft.missing, 'A bowl holds 100 to 400 ml.');
      expect(draft.grams, '8,5');
    });
  });

  group('the time of the server', () {
    Future<Duration> ahead(Duration difference, {Duration took = Duration.zero}) {
      var time = now;
      return withClock(Clock(() => time), () async {
        final client = MockClient((_) async {
          time = time.add(took);
          return http.Response('{}', 200, headers: {'date': HttpDate.format(now.add(difference))});
        });
        final api = Api(base: 'https://lab.test', client: client);
        await api.get('/v1/me');
        return api.ahead;
      });
    }

    test('counts when this phone is minutes behind', () async {
      expect((await ahead(const Duration(minutes: 3))).inSeconds, 180);
    });

    test('is not followed for the noise of the network, or after a slow answer', () async {
      expect(await ahead(const Duration(seconds: 1)), Duration.zero);
      const slow = Duration(seconds: 30);
      expect(await ahead(const Duration(minutes: 3), took: slow), Duration.zero);
    });
  });
}
