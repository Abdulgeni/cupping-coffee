import 'package:addis_cupping/core/home.dart';
import 'package:addis_cupping/core/steps.dart';
import 'package:addis_cupping/core/words.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

void main() {
  // The website runs the same cases, so the phone and the laptop cannot disagree.
  const folder = '../../packages/contracts/test';

  for (final row in ((readJson('$folder/steps.json') as Json)['lots'] as List).cast<Json>()) {
    test('the way of a lot: ${row['name']}', () {
      final [isGraded, isRoasted, isCupped] = (row['is'] as List).cast<bool>();
      final progress = Progress(
        isGraded: isGraded,
        isRoasted: isRoasted,
        isCupped: isCupped,
        verdict: row['verdict'] as String?,
      );
      expect(progress.step.name, row['step']);
      expect([for (final step in Step.way) progress.markOf(step).name], row['marks']);
    });
  }

  final cases = readJson('$folder/home.json') as Json;
  Json screen({bool isCupper = false}) => {
    'tables': [
      for (final table in (cases['tables'] as List).cast<Json>())
        {...table, 'status': 'scoring', 'createdAt': '2026-12-28T08:00:00.000Z', 'coffees': 4},
    ],
    'asks': cases['asks'],
    'lots': isCupper
        ? null
        : {
            'steps': {'grade': 2, 'roast': 0, 'cup': 0, 'decide': 1, 'done': 0},
            'toDecide': cases['toDecide'],
          },
    'latest': <Json>[],
  };
  List<String> said(Home home, {required bool mayDecide}) => [
    for (final todo in home.todos(
      mayDecide: mayDecide,
      now: DateTime.parse(cases['now'] as String),
    ))
      switch (todo) {
        ToSwap() => 'swap ${todo.id}',
        ToScore() => 'score ${todo.id}',
        ToOpen() => 'ask ${todo.id}',
        ToReveal() => 'reveal ${todo.id}',
        ToDecideAbout() => 'decide ${todo.id}',
      },
  ];

  test('what waits, the most urgent first', () {
    final home = Home.fromJson(screen());
    final all = (cases['todos'] as List).cast<String>();
    expect(said(home, mayDecide: true), all);
    expect(said(home, mayDecide: false), all.sublist(0, all.length - 1));
    expect(home.steps?[Step.grade], 2);
  });

  test('a cupper has no lots', () {
    final home = Home.fromJson(screen(isCupper: true));
    expect(home.steps, isNull);
    expect(home.toDecide, isEmpty);
  });

  test('greets by the clock in Addis Ababa, also when the phone has another one', () {
    // Three hours later there: 5, 11, 12, 17, 18 and 2 at night.
    expect(
      [
        for (final hour in [2, 8, 9, 14, 15, 23]) greetingAt(DateTime.utc(2026, 12, 28, hour)),
      ],
      [
        for (final part in ['morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening'])
          'Good $part',
      ],
    );
  });
}
