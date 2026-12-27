import 'package:addis_cupping/core/description.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json, Protocol;
import 'package:flutter_test/flutter_test.dart' hide Description;

import 'helpers.dart';

void main() {
  // The website runs the same cases, so the phone and the laptop cannot disagree.
  final cases = readJson('../../packages/contracts/test/description.json') as Json;
  List<Json> rows(String name) => (cases[name] as List<dynamic>).cast<Json>();

  for (final row in rows('levels')) {
    test('${row['strength']} is ${row['level']}', () {
      expect(levelOf(row['strength'] as num), row['level']);
    });
  }

  for (final row in rows('missing')) {
    test('knows what is open: ${row['missing']}', () {
      final description = Description.fromJson({
        'strengths': row['strengths'],
        'tastes': <String>[],
        'feels': <String>[],
      });
      expect(description.missing, row['missing']);
    });
  }

  for (final row in rows('together').where((row) => row['described'] != null)) {
    test('says it in the same words: ${row['name']}', () {
      expect(Described.fromJson(row['described'] as Json).inWords, row['says']);
    });
  }

  test('takes at most two words of a kind, and a second touch takes one back', () {
    final two = const Description().toggleTaste('sweet').toggleTaste('sour').toggleTaste('bitter');
    expect(two.tastes, ['sweet', 'sour']);
    expect(two.toggleTaste('sweet').toggleTaste('bitter').tastes, ['sour', 'bitter']);
    expect(two.toggleFeel('oily').rate('flavor', 9).toJson(), {
      'strengths': {'flavor': 9},
      'tastes': ['sweet', 'sour'],
      'feels': ['oily'],
    });
  });

  test('fits the forms that rate the same seven parts', () {
    expect(canDescribe(Protocol.fromJson(cva)), isTrue);
    expect(canDescribe(Protocol.fromJson(sca)), isFalse);
  });
}
