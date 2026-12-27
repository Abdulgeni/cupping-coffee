import 'dart:async';

import 'package:addis_cupping/core/api.dart';
import 'package:addis_cupping/core/models.dart';
import 'package:addis_cupping/core/sheet_saver.dart';
import 'package:addis_cupping/core/sheet_state.dart';
import 'package:cupping_protocols/cupping_protocols.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

final class _Store implements SheetStore {
  final Map<String, Json> records = {};

  @override
  Json? read(String id) => records[id];
  @override
  void write(String id, Json record) => records[id] = record;
  @override
  void delete(String id) => records.remove(id);
}

final _protocol = Protocol.fromJson(cva);
final _empty = emptySheet(_protocol);
Content _rated(double value) =>
    (sheet: _empty.rate('flavor', value), notes: const [], description: null);
MySheet _mine({int revision = 0, double? flavor, double? total}) => MySheet(
  coffeeId: 'c1',
  sheet: flavor == null ? null : _rated(flavor).sheet,
  notes: const [],
  revision: revision,
  total: total,
);

void main() {
  late _Store store;
  late List<Json> sent;
  late Future<Answer> Function(Json body) answer;
  final opened = <SheetSaver>{};
  void close(SheetSaver saver) {
    if (opened.remove(saver)) saver.dispose();
  }

  tearDown(() => opened.toList().forEach(close));
  setUp(() {
    store = _Store();
    sent = [];
    answer = (body) async => Answer(200, {'revision': (body['revision'] as int) + 1});
  });

  SheetSaver open([MySheet? mine]) {
    final saver = SheetSaver(
      start: [mine ?? _mine()],
      empty: _empty,
      save: (_, body) {
        sent.add(body);
        return answer(body);
      },
      store: store,
      delay: const Duration(milliseconds: 5),
      retryDelay: const Duration(milliseconds: 20),
    );
    opened.add(saver);
    return saver;
  }

  double? flavorOf(SheetSaver saver) => saver['c1'].content.sheet.ratings['flavor'];

  /// Moves the clock of the test, so a slow computer makes no difference.
  Future<void> wait(WidgetTester tester, [int ms = 40]) => tester.pump(Duration(milliseconds: ms));

  testWidgets('sends quick changes once, and only the last one', (tester) async {
    final saver = open()
      ..change('c1', _rated(6))
      ..change('c1', _rated(7));
    await wait(tester);
    expect(sent, hasLength(1));
    expect(saver['c1'].status, SaveStatus.saved);
    expect(saver['c1'].revision, 1);
  });

  testWidgets('keeps the work without internet, tries again, and survives a restart', (
    tester,
  ) async {
    answer = (_) async => const Answer(0);
    final saver = open()..change('c1', _rated(8));
    await wait(tester);
    expect(saver['c1'].status, SaveStatus.waiting);
    expect(sent.length, greaterThan(1));
    close(saver);

    answer = (body) async => Answer(200, {'revision': (body['revision'] as int) + 1});
    final again = open();
    expect(flavorOf(again), 8);
    await wait(tester);
    expect(again['c1'].status, SaveStatus.saved);
  });

  testWidgets('sends the same thing again after a lost answer, before anything newer', (
    tester,
  ) async {
    final first = Completer<Answer>();
    answer = (_) => first.future;
    final saver = open()..change('c1', _rated(6));
    await wait(tester, 15);
    saver.change('c1', _rated(9));
    answer = (body) async => Answer(200, {'revision': (body['revision'] as int) + 1});
    first.complete(const Answer(0));
    await wait(tester, 80);
    final ratings = [
      for (final body in sent) ((body['sheet'] as Json)['ratings'] as Json)['flavor'],
    ];
    expect(ratings, [6, 6, 9]);
    expect(saver['c1'].revision, 2);
  });

  test('trusts the phone over an older copy of the session', () async {
    final saver = open()..change('c1', _rated(8));
    await saver.settle();
    close(saver);
    // Without internet the session comes from the phone, from before the scores.
    final again = open();
    expect(flavorOf(again), 8);
    expect(again['c1'].revision, 1);
    expect(again['c1'].status, SaveStatus.saved);
  });

  test('trusts the server when another device was faster', () async {
    answer = (_) async => const Answer(0);
    close(open()..change('c1', _rated(8)));
    final again = open(_mine(revision: 3, flavor: 5));
    expect(flavorOf(again), 5);
    expect(store.records, isEmpty);
  });

  testWidgets('stops and says why when the server refuses', (tester) async {
    for (final (status, expected) in [
      (409, SaveStatus.stale),
      (423, SaveStatus.closed),
      (422, SaveStatus.refused),
    ]) {
      store.records.clear();
      sent.clear();
      answer = (_) async => Answer(status);
      final saver = open()..change('c1', _rated(8));
      await wait(tester, 60);
      expect(saver['c1'].status, expected);
      expect(sent, hasLength(1));
    }
  });

  test('a locked sheet cannot change, also after a restart', () async {
    final saver = open()..change('c1', _rated(8));
    await saver.settle();
    saver
      ..setLocked('c1', 90)
      ..change('c1', _rated(1));
    expect(flavorOf(saver), 8);
    final again = open();
    expect(again['c1'].total, 90);
  });

  test('a sheet that the host opened again can change, on every phone', () async {
    final saver = open()..change('c1', _rated(3));
    await saver.settle();
    saver.setLocked('c1', 68.5);
    close(saver);

    // This phone still has its locked copy. The server has a newer, open one.
    final again = open(_mine(revision: 2, flavor: 3));
    expect(again['c1'].isLocked, isFalse);
    again.change('c1', _rated(8));
    expect(await again.settle(), isTrue);
    expect(sent.last, containsPair('revision', 2));
    expect(flavorOf(again), 8);
  });
}
