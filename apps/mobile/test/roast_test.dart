import 'package:addis_cupping/core/lab.dart';
import 'package:addis_cupping/core/roast.dart';
import 'package:clock/clock.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

final now = DateTime.utc(2026, 12, 26, 9);

SampleRoast sampleOf(Duration rest, {double? color, List<String> problems = const []}) =>
    SampleRoast(
      id: 'r1',
      roastedAt: now.subtract(rest),
      roast: Roast(color: color, problems: problems),
    );

void main() {
  // The website runs the same cases, so the phone and the laptop cannot disagree.
  final cases = readJson('../../packages/contracts/test/roast.json') as Json;
  List<Json> rows(String name) => (cases[name] as List<dynamic>).cast<Json>();

  for (final row in rows('rests')) {
    test('a rest of ${row['rest']} ms is ${row['state']}', () {
      final roastedAt = now.subtract(Duration(milliseconds: row['rest'] as int));
      expect(restOf(roastedAt, now).name, row['state']);
      expect(restHours(roastedAt, now), row['hours']);
    });
  }

  for (final row in rows('deviations')) {
    test('outside the standard: ${row['name']}', () {
      final rest = row['rest'] as int?;
      final sample = sampleOf(
        Duration(milliseconds: rest ?? 0),
        color: (row['color'] as num?)?.toDouble(),
        problems: (row['problems'] as List<dynamic>).cast<String>(),
      );
      expect(sample.sayDeviations(rest == null ? null : now), row['says']);
    });
  }

  test('says whether a sample can go on the table, in the words of the website', () {
    String title(int hours) => sampleOf(Duration(hours: hours)).judge(now).title;
    expect([2, 8, 24, 25].map(title), [
      'Still resting',
      'Ready to cup',
      'Ready to cup',
      'Past 24 hours',
    ]);
    final fresh = sampleOf(const Duration(hours: 2));
    // 9:00 in UTC is 12:00 in Addis Ababa.
    expect(fresh.judge(now).text, 'It is ready from 26 December, 18:00 until 27 December, 10:00.');
    expect(fresh.sayRoasted(now), 'Roasted 26 December, 10:00, 2 hours ago');
    expect(
      sampleOf(const Duration(hours: 10), problems: ['burnt']).judge(now).title,
      'Do not cup this roast',
    );
  });

  group('the form', () {
    test('comes back the same when it is completed later', () {
      final draft = RoastDraft({
        'time': '9:30',
        'firstCrack': '7.45',
        'greenGrams': '100',
        'roastedGrams': '86,5',
      })..toggleProblem('baked');
      final roast = draft.check(now).roast!;
      expect((roast.seconds, roast.firstCrack, roast.roastedGrams), (570, 465, 86.5));
      expect(roast.problems, ['baked']);
      final sample = SampleRoast(id: 'r1', roastedAt: now, roast: roast);
      final again = RoastDraft.of(sample, Duration.zero).check(now);
      expect(again.roast!.toJson(), roast.toJson());
      expect(again.roastedAt.isAtSameMomentAs(now), isTrue);
    });

    test('says what is wrong', () {
      String? problem(Map<String, String> texts) =>
          RoastDraft(texts).check(now).problem?.split('.').first;
      final later = now.add(const Duration(hours: 1)).millisecondsSinceEpoch;
      expect(problem({}), isNull);
      expect(problem({'startedAt': '1'}), 'The roast is still running');
      expect(problem({'roastedAt': '$later'}), 'The beans cannot come out in the future');
      expect(problem({'time': '9:75'}), 'Check the roast time');
      expect(problem({'time': '9:30', 'firstCrack': '9:45'}), 'Check the first crack');
      expect(problem({'firstCrack': '7:45'}), 'Check the first crack');
      expect(problem({'greenGrams': '86', 'roastedGrams': '100'}), 'Check the roasted beans');
      expect(problem({'color': 'brown'}), 'Check the color');
    });
  });

  group('on a phone', () {
    late FakeServer server;
    late Phone phone;
    Lab lab() => phone.account.lab!;
    setUp(() async {
      server = FakeServer(role: 'judge');
      phone = Phone(server);
      await phone.account.signIn('hanna@lab.et', 'right password');
      await lab().lots.load();
    });
    tearDown(() => phone.account.lab?.dispose());

    test('a roast without internet keeps its time, also when Android closes the app', () async {
      server.isOnline = false;
      final roastedAt = DateTime.now().subtract(const Duration(hours: 1));
      lab().roasts.save('a1b2c3', roastedAt, const Roast(seconds: 570));
      await lab().roasts.send();
      expect(lab().hasUnsent, isTrue);
      lab().dispose();

      phone = phone.openAgain();
      server.isOnline = true;
      await phone.account.start();
      expect(lab().roasts.newestFor('a1b2c3')!.roast.seconds, 570);
      await withClock(
        Clock.fixed(DateTime.now().add(const Duration(hours: 5))),
        () => lab().roasts.send(),
      );
      final saved = DateTime.parse(server.roasts['a1b2c3']!.single['roastedAt'] as String);
      expect(saved.difference(roastedAt).inSeconds, 0);
      expect(lab().hasUnsent, isFalse);
    });

    test('a color that is added while the roast is on its way reaches the server', () async {
      lab().roasts.save('a1b2c3', DateTime.now(), const Roast(seconds: 570));
      final id = lab().roasts.newestFor('a1b2c3')!.id;
      final sending = lab().roasts.send();
      lab().roasts.save('a1b2c3', DateTime.now(), const Roast(seconds: 570, color: 63), id: id);
      await sending;
      await lab().roasts.send();
      expect((server.roasts['a1b2c3']!.single['roast'] as Json)['color'], 63);
      expect(lab().roasts.allFor('a1b2c3')!.single.roast.color, 63);
      expect(lab().hasUnsent, isFalse);
    });

    test('the newest roast goes on the table with its lot', () async {
      await lab().protocols.load();
      lab().roasts.save('a1b2c3', DateTime.now(), const Roast());
      final id = lab().roasts.newestFor('a1b2c3')!.id;
      final draft = lab().openDraft();
      draft.coffees.removeRange(0, 3);
      draft
        ..addLot(lab().lots.find('a1b2c3')!)
        ..toggleCupper('hanna');
      expect((await lab().setTable(draft)).problem, isNull);
      expect((server.made.values.single['coffees'] as List<dynamic>).single, {
        'lotId': 'a1b2c3',
        'roastId': id,
      });
    });

    test('says why the server refused a change', () async {
      server.roastRefusal = 423;
      lab().roasts.save('a1b2c3', DateTime.now(), const Roast());
      await lab().roasts.send();
      final id = lab().roasts.newestFor('a1b2c3')!.id;
      expect(lab().roasts.refusalOf(id), 'A revealed table used this roast, so it stays as it is.');
      lab().roasts.discard(id);
      expect(lab().hasUnsent, isFalse);
    });
  });
}
