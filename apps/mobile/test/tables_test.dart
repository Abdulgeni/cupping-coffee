import 'package:addis_cupping/core/tables.dart';
import 'package:addis_cupping/core/words.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

void main() {
  // The website runs the same cases, so the phone and the laptop cannot disagree.
  final cases = readJson('../../packages/contracts/test/tables.json') as Json;

  test('a table waits only when its day has come', () {
    final now = DateTime.parse(cases['now'] as String);
    for (final row in (cases['due'] as List).cast<Json>()) {
      final heldAt = DateTime.tryParse('${row['heldAt']}');
      expect(isDue(heldAt, now), row['is'], reason: '$heldAt');
    }
  });

  test('every code has its own bowl', () {
    for (final row in (cases['seeds'] as List).cast<Json>()) {
      expect(seedOfCode(row['code'] as String), row['seed']);
    }
  });

  test('a table that was kept without a kind is a blind one', () {
    expect(TableKind.of(null), TableKind.blind);
    expect(TableKind.of('double'), TableKind.doubleBlind);
  });

  test('a day is chosen on the clock of the lab', () {
    final time = fromLabTime(DateTime(2027), 1, 30);
    expect(time.toIso8601String(), '2026-12-31T22:30:00.000Z');
    expect(plannedFor(time), 'Friday 1 January at 01:30');
  });
}
