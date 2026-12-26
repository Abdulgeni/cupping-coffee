import 'package:addis_cupping/core/green.dart';
import 'package:addis_cupping/core/lab.dart';
import 'package:addis_cupping/core/lot.dart';
import 'package:clock/clock.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

void main() {
  // The website runs the same cases, so the phone and the laptop cannot disagree.
  final cases = readJson('../../packages/contracts/test/green.json') as Json;
  List<Json> rows(String name) => (cases[name] as List<dynamic>).cast<Json>();

  for (final row in rows('verdicts')) {
    test('green beans: ${row['name']}', () {
      final green = Green.fromJson({
        'screens': <String, dynamic>{},
        'moisture': null,
        'remarks': '',
        ...row['green'] as Json,
      });
      expect((green.category1, green.category2), (row['category1'], row['category2']));
      expect([for (final reason in green.reasons) reason.name], row['reasons']);
    });
  }

  for (final row in rows('sieves')) {
    test('the screens ${row['screens']}', () {
      final grams = (row['screens'] as Json).map((k, v) => MapEntry(k, (v as num).toDouble()));
      expect(Green(grams: grams).evenScreen, row['even']);
    });
  }

  group('the form', () {
    test('takes a comma, and comes back the same for a correction', () {
      final draft = GreenDraft({
        'shell': '7',
        '16': '200,5',
        'below': '149.5',
        'moisture': '10,8',
        'odor': 'strange',
      });
      final green = draft.check().green!;
      expect(green.beans, {'shell': 7});
      expect((green.moisture, green.isOdorClean), (10.8, false));
      expect(green.grams, {'16': 200.5, 'below': 149.5});
      expect(GreenDraft.of(green).check().green!.toJson(), green.toJson());
    });

    test('says what is wrong', () {
      String? problem(Map<String, String> texts) => GreenDraft(texts).check().problem;
      expect(problem({}), isNull);
      expect(
        problem({'16': '300'}),
        'The screens add up to 300 g. They have to come to about 350 g, or stay empty.',
      );
      expect(problem({'16': 'x'}), 'Check the grams on the screens.');
      expect(problem({'shell': '9999'}), 'Check the number for \u201cShell\u201d.');
      expect(problem({'moisture': 'wet'}), startsWith('Check the moisture.'));
      expect(problem({'waterActivity': '55'}), startsWith('Check the water activity.'));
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
    const green = Green(beans: {'shell': 6});

    test('a grading survives when Android closes the app, and keeps its time', () async {
      final start = DateTime.now();
      await withClock(Clock.fixed(start), () async {
        lab().gradings.add('a1b2c3', green);
        await lab().gradings.send();
      });
      expect(lab().hasUnsent, isTrue);
      lab().dispose();

      phone = phone.openAgain();
      server.isOnline = true;
      await phone.account.start();
      expect(lab().gradings.waitingFor('a1b2c3').single.green.category2, 1);
      final later = start.add(const Duration(hours: 5));
      await withClock(Clock.fixed(later), () => lab().gradings.send());
      final saved = server.gradings['a1b2c3']!.single;
      final at = DateTime.parse(saved['gradedAt'] as String);
      expect(at.difference(start).inSeconds, 0);
      expect(lab().hasUnsent, isFalse);
      expect(lab().lots.detail('a1b2c3').value!.gradings.single.gradedBy, 'Hanna');
    });

    test('a grading waits until its new lot has reached the server', () async {
      final fields = (LotDraft.fresh(DateTime(2026, 12))..['name'] = 'Uraga').check().fields!;
      final id = lab().lots.add(fields);
      lab().gradings.add(id, green);
      await lab().gradings.send();
      await lab().lots.send();
      expect(server.gradings, isEmpty);

      server.isOnline = true;
      await lab().lots.send();
      await lab().gradings.send();
      expect(server.gradings[id], hasLength(1));
      expect(lab().hasUnsent, isFalse);
    });

    test('says why the server refused, and lets go of it', () async {
      server
        ..isOnline = true
        ..gradingRefusal = 403;
      lab().gradings.add('a1b2c3', green);
      await lab().gradings.send();
      final waiting = lab().gradings.waitingFor('a1b2c3').single;
      expect(lab().gradings.refusalOf(waiting.id), 'Only judges and admins can grade green beans.');
      lab().gradings.discard(waiting.id);
      expect(lab().hasUnsent, isFalse);
    });
  });
}
