import 'dart:convert';
import 'dart:io';

import 'package:cupping_protocols/cupping_protocols.dart';
import 'package:test/test.dart';

// The same files that the TypeScript engine is tested with.
const _data = '../protocols/src/data';

dynamic _read(String name) =>
    jsonDecode(File('$_data/$name').readAsStringSync());

void main() {
  final protocols = {
    for (final id in ['cva-affective', 'sca-2004'])
      id: Protocol.fromJson(_read('$id.v1.json') as Json),
  };
  final vectors = (_read('vectors.json') as List<dynamic>).cast<Json>();

  group('shared scoring examples', () {
    for (final vector in vectors) {
      test(vector['name'] as String, () {
        final sheet = Sheet.fromJson(vector['sheet'] as Json);
        final expected = vector['expected'] as Json;
        final score = scoreSheet(protocols[sheet.protocolId]!, sheet);
        switch (score) {
          case CompleteScore(:final total, :final deductions):
            expect(expected['status'], 'complete');
            expect(total, expected['total']);
            expect(deductions, expected['deductions']);
          case IncompleteScore(:final missing):
            expect(expected['status'], 'incomplete');
            expect(missing, expected['missing']);
        }
      });
    }
  });

  test('a sheet survives being saved and read again', () {
    for (final vector in vectors) {
      final sheet = Sheet.fromJson(vector['sheet'] as Json);
      final copy = Sheet.fromJson(
        jsonDecode(jsonEncode(sheet.toJson())) as Json,
      );
      expect(jsonEncode(copy.toJson()), jsonEncode(sheet.toJson()));
    }
  });

  test('knows every flavor and its color', () {
    final flavors = Flavors.fromJson(_read('flavors.json') as List<dynamic>);
    expect(flavors.families, hasLength(10));
    expect(flavors.find('jasmine')?.name, 'Jasmine');
    expect(flavors.find('jasmine')?.color, flavors.families.first.color);
    expect(flavors.find('nothing'), isNull);
  });

  group('sheets that do not fit the form', () {
    final good = vectors.first['sheet'] as Json;
    final ratings = good['ratings'] as Json;
    final cups = good['cups'] as List<dynamic>;
    List<Json> marked(String mark) => [
      for (final _ in cups) {'mark': mark, 'failed': <String>[]},
    ];

    final bad = <String, Json>{
      'a rating above the scale': {
        'ratings': {...ratings, 'flavor': 10},
      },
      'a rating between steps': {
        'ratings': {...ratings, 'flavor': 7.5},
      },
      'an unknown section': {
        'ratings': {...ratings, 'body': 7},
      },
      'too few cups': {'cups': cups.sublist(1)},
      'an unknown cup mark': {'cups': marked('fault')},
      'an unknown defect type': {
        'cups': marked('defect'),
        'defectType': 'smoky',
      },
      'a defect type with no defect': {'defectType': 'moldy'},
    };
    bad.forEach((name, change) {
      test('rejects $name', () {
        final sheet = Sheet.fromJson({...good, ...change});
        expect(
          () => scoreSheet(protocols['cva-affective']!, sheet),
          throwsA(isA<InvalidSheetException>()),
        );
      });
    });
  });
}
