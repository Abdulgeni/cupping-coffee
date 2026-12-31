import 'package:addis_cupping/core/cups.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

void main() {
  test('gives a coffee the same cup as the website', () {
    for (final row
        in (readJson('../../packages/brand/test/cups.json') as List<dynamic>).cast<Json>()) {
      expect(cupOf(row['seed'] as int), (photo: row['photo'], turn: row['turn']));
    }
  });

  test('knows the same flavors as the website', () {
    expect(
      readJson('assets/flavors.json'),
      readJson('../../packages/protocols/src/data/flavors.json'),
    );
  });
}
