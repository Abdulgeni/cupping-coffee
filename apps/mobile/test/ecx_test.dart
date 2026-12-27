import 'package:addis_cupping/core/ecx.dart';
import 'package:addis_cupping/core/green.dart';
import 'package:addis_cupping/core/lab.dart';
import 'package:addis_cupping/core/lot.dart';
import 'package:clock/clock.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

EcxSheet read(Json part) => EcxSheet.fromJson({'kind': 'washed', 'remarks': '', ...part});

void main() {
  // The website runs the same cases, so the phone and the laptop cannot disagree.
  final cases = readJson('../../packages/contracts/test/ecx.json') as Json;
  List<Json> rows(String name) => (cases[name] as List<dynamic>).cast<Json>();

  for (final row in rows('results')) {
    test('the ECX grade: ${row['name']}', () {
      final sheet = read(row['sheet'] as Json);
      expect((sheet.raw, sheet.cup, sheet.grade), (row['raw'], row['cup'], row['grade']));
      expect(sheet.missing, row['missing']);
      expect(sheet.isForSpecialty, row['isForSpecialty']);
      expect(sheet.problems, isEmpty);
    });
  }

  for (final row in rows('bands')) {
    test('points for ${row['part']} in ${row['kind']} coffee', () {
      final part = row['part'] as String;
      final key = part == 'primary' ? 'primary' : 'secondaryGrams';
      expect([
        for (final value in row['values'] as List<dynamic>)
          read({'kind': row['kind'], key: value}).pointsOf(part),
      ], row['points']);
    });
  }

  for (final row in rows('exports')) {
    test('the limits for export: ${row['moisture']} and ${row['screen14']}', () {
      final sheet = read(row);
      expect([if (sheet.isTooWet) 'wet', if (sheet.isTooSmall) 'small'], row['problems']);
    });
  }

  for (final row in rows('fromGreen')) {
    test('takes over what the green grading knows: ${row['primary']}', () {
      final green = Green.fromJson({'remarks': '', ...row});
      final (:primary, :moisture, :screen14) = knownFrom(green);
      expect((primary, moisture, screen14), (row['primary'], row['moisture'], row['screen14']));
    });
  }

  group('the form', () {
    test('comes back the same when it is completed later', () {
      final draft = EcxDraft({
        'kind': 'washed',
        'primary': '3',
        'secondaryGrams': '17,5',
        'shape': 'good',
        'odor': 'clean',
        'moisture': '11.25',
      });
      final sheet = draft.check().sheet!;
      expect((sheet.secondaryGrams, sheet.raw), (17.5, 32));
      expect(sheet.missing, ['color', 'cleanness', 'acidity', 'body', 'flavor']);
      expect(EcxDraft.of(sheet).check().sheet!.toJson(), sheet.toJson());
    });

    test('starts with the process and the green beans, and leaves honey to a person', () {
      const green = Green(beans: {'fullBlack': 2}, grams: {'16': 300, 'below': 50}, moisture: 11.2);
      expect(EcxDraft.fresh('natural', green).texts, {
        'kind': 'unwashed',
        'primary': '2',
        'moisture': '11.2',
        'screen14': '85.7',
      });
      expect(EcxDraft.fresh('honey', null).texts, isEmpty);
    });

    test('leaves out the shape and the color of natural coffee', () {
      final draft = EcxDraft({'kind': 'unwashed', 'shape': 'good', 'odor': 'clean'});
      expect(draft.check().sheet!.steps, {'odor': 'clean'});
    });

    test('says what is wrong', () {
      String? problem(Map<String, String> texts) =>
          EcxDraft({'kind': 'washed', ...texts}).check().problem;
      expect(problem({}), isNull);
      expect(EcxDraft().check().problem, 'Choose washed or natural.');
      expect(problem({'primary': '2.5'}), startsWith('Check the primary defects.'));
      expect(problem({'secondaryGrams': '400'}), startsWith('Check the weight of the secondary'));
      expect(problem({'moisture': 'wet'}), startsWith('Check the moisture.'));
      expect(problem({'screen14': '101'}), startsWith('Check the part on screen 14.'));
    });

    test('says a limit exactly, and not rounded', () {
      expect(const EcxSheet(isWashed: true, moisture: 11.52).problems, [
        'The moisture is 11.52%. The ECX allows at most 11.5% for export.',
      ]);
    });
  });

  group('without internet', () {
    late FakeServer server;
    late Phone phone;
    Lab lab() => phone.account.lab!;
    setUp(() async {
      server = FakeServer(role: 'judge');
      phone = Phone(server);
      await phone.account.signIn('hanna@lab.et', 'right password');
      server.isOnline = false;
    });
    tearDown(() => phone.account.lab?.dispose());
    const raw = EcxSheet(isWashed: true, primary: 3);

    test('a sheet survives when Android closes the app, and keeps its time', () async {
      final start = DateTime.now();
      await withClock(Clock.fixed(start), () async {
        lab().ecx.add('a1b2c3', raw);
        await lab().ecx.send();
      });
      expect(lab().hasUnsent, isTrue);
      lab().dispose();

      phone = phone.openAgain();
      server.isOnline = true;
      await phone.account.start();
      expect(lab().ecx.waitingFor('a1b2c3').single.sheet.raw, 8);
      final later = start.add(const Duration(hours: 5));
      await withClock(Clock.fixed(later), () => lab().ecx.send());
      final saved = server.ecx['a1b2c3']!.single;
      expect(DateTime.parse(saved['gradedAt'] as String).difference(start).inSeconds, 0);
      expect(lab().hasUnsent, isFalse);
      expect(lab().lots.detail('a1b2c3').value!.ecx.single.gradedBy, 'Hanna');
    });

    test('a sheet waits until its new lot has reached the server', () async {
      final fields = (LotDraft.fresh(DateTime(2026, 12))..['name'] = 'Uraga').check().fields!;
      final id = lab().lots.add(fields);
      lab().ecx.add(id, raw);
      await lab().ecx.send();
      expect(server.ecx, isEmpty);
      server.isOnline = true;
      await lab().lots.send();
      await lab().ecx.send();
      expect(server.ecx[id], hasLength(1));
    });

    test('says why the server refused, and lets go of it', () async {
      server
        ..isOnline = true
        ..ecxRefusal = 403;
      lab().ecx.add('a1b2c3', raw);
      await lab().ecx.send();
      final waiting = lab().ecx.waitingFor('a1b2c3').single;
      expect(lab().ecx.refusalOf(waiting.id), 'Only judges and admins can work out the ECX grade.');
      lab().ecx.discard(waiting.id);
      expect(lab().hasUnsent, isFalse);
    });
  });
}
