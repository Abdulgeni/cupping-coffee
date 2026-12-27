import 'package:addis_cupping/core/decision.dart';
import 'package:addis_cupping/core/ecx.dart';
import 'package:addis_cupping/core/green.dart';
import 'package:addis_cupping/core/lab.dart';
import 'package:addis_cupping/core/lot.dart';
import 'package:clock/clock.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

void main() {
  // The website runs the same cases, so the phone and the laptop cannot disagree.
  final cases = readJson('../../packages/contracts/test/decision.json') as Json;
  List<Json> rows(Json from, String name) => (from[name] as List<dynamic>).cast<Json>();

  for (final row in rows(cases, 'lots')) {
    test('what a decision is based on: ${row['name']}', () {
      final at = DateTime.utc(2026);
      final (:basis, :facts) = weigh(
        gradings: [
          for (final one in rows(row, 'gradings'))
            Grading(
              id: one['id'] as String,
              gradedAt: at,
              green: Green(beans: (one['defects'] as Json).cast<String, int>()),
            ),
        ],
        ecx: [
          for (final one in rows(row, 'ecx'))
            EcxGrading(
              id: one['id'] as String,
              gradedAt: at,
              sheet: EcxSheet.fromJson({'remarks': '', ...one['sheet'] as Json}),
            ),
        ],
        cuppings: [
          for (final one in rows(row, 'cuppings'))
            LotCupping.fromJson({
              'sessionName': 'Table',
              'revealedAt': '2026-12-25T09:00:00.000Z',
              'notes': <Json>[],
              ...one,
            }),
        ],
      );
      expect(basisToJson(basis), row['basis']);
      expect(facts.toJson(), row['facts']);
      expect([
        for (final cell in facts.cells) [cell.value, cell.note, cell.isBad],
      ], row['cells']);
      expect(facts.inWords, row['says']);
      expect(Facts.fromJson(facts.toJson()).inWords, row['says']);
    });
  }

  for (final row in rows(cases, 'newer')) {
    test('knows what is newer: ${row['newer']}', () {
      expect(
        newerThan(basisFrom(row['then'] as Json), basisFrom(row['now'] as Json)),
        row['newer'],
      );
    });
  }

  group('without internet', () {
    late FakeServer server;
    late Phone phone;
    Lab lab() => phone.account.lab!;
    setUp(() async {
      server = FakeServer(role: 'admin');
      phone = Phone(server);
      await phone.account.signIn('hanna@lab.et', 'right password');
      await lab().lots.load();
      await lab().lots.detail('a1b2c3').load();
      server.isOnline = false;
    });
    tearDown(() => phone.account.lab?.dispose());

    Choosing decisionOn(String lotId) {
      final detail = lab().lots.detail(lotId).value;
      final (:basis, :facts) = weigh(
        gradings: lab().gradings.waitingFor(lotId),
        ecx: lab().ecx.waitingFor(lotId),
        cuppings: detail?.cuppings ?? const [],
      );
      return (verdict: 'approved', reason: 'Clean and sweet', basis: basis, facts: facts);
    }

    test('goes after the grading it is based on, and keeps its time', () async {
      final start = DateTime.now();
      withClock(Clock.fixed(start), () {
        lab().gradings.add('a1b2c3', const Green());
        lab().decisions.add('a1b2c3', decisionOn('a1b2c3'));
      });
      await lab().decisions.send();
      expect(lab().hasUnsent, isTrue);
      lab().dispose();

      phone = phone.openAgain();
      server.isOnline = true;
      await phone.account.start();
      expect(lab().decisions.waitingFor('a1b2c3').single.facts.isGreenWithin, isTrue);
      await withClock(Clock.fixed(start.add(const Duration(hours: 3))), () async {
        // This one is asked first, but it has to wait.
        await lab().decisions.send();
        await lab().gradings.send();
        await lab().decisions.send();
      });
      expect(lab().hasUnsent, isFalse);
      final saved = server.decisions['a1b2c3']!.single;
      expect(DateTime.parse(saved['decidedAt'] as String).difference(start).inSeconds, 0);
      expect(saved['basis'], {
        'score': 'c2',
        'ecx': null,
        'green': server.gradings['a1b2c3']!.single['id'],
      });
    });

    test('still counts when the beans were graded again after it', () async {
      final start = DateTime.now();
      withClock(Clock.fixed(start), () => lab().decisions.add('a1b2c3', decisionOn('a1b2c3')));
      withClock(
        Clock.fixed(start.add(const Duration(minutes: 5))),
        () => lab().gradings.add('a1b2c3', const Green(beans: {'fullBlack': 2})),
      );
      server.isOnline = true;
      await withClock(Clock.fixed(start.add(const Duration(hours: 1))), () async {
        await lab().gradings.send();
        await lab().decisions.send();
      });
      expect(lab().hasUnsent, isFalse);
      expect(server.decisions['a1b2c3'], hasLength(1));
      expect(server.gradings['a1b2c3'], hasLength(1));
    });

    test('is refused when somebody else found something new', () async {
      lab().decisions.add('a1b2c3', decisionOn('a1b2c3'));
      server
        ..isOnline = true
        ..gradings['a1b2c3'] = [
          {
            'id': 'g9',
            'gradedAt': '2026-12-26T06:00:00.000Z',
            'gradedBy': 'Selam',
            'green': const Green(beans: {'fullBlack': 2}).toJson(),
          },
        ];
      await lab().decisions.send();
      final waiting = lab().decisions.waitingFor('a1b2c3').single;
      expect(
        lab().decisions.refusalOf(waiting.id),
        'Something new came in about this lot. Look at it, then decide again.',
      );
      expect(server.decisions, isEmpty);
      lab().decisions.discard(waiting.id);
      expect(lab().hasUnsent, isFalse);
    });
  });
}
