import 'package:addis_cupping/core/bowl_pixels.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

void main() {
  test('draws the same bowl as the website', () {
    final example = readJson('../../packages/brand/test/bowl-example.json') as Json;
    final image = bowlPixels((
      colors: (example['colors'] as List<dynamic>).cast<String>(),
      seed: example['seed'] as int,
      pixels: example['pixels'] as int,
    ));
    final expected = (example['image'] as List<dynamic>).cast<int>();
    expect(image, hasLength(expected.length));
    for (final (i, value) in image.indexed) {
      // The last digit of a sine may differ between two computers.
      expect(value, closeTo(expected[i], 1), reason: 'number $i');
    }
  });

  test('knows the same flavors as the website', () {
    expect(
      readJson('assets/flavors.json'),
      readJson('../../packages/protocols/src/data/flavors.json'),
    );
  });
}
