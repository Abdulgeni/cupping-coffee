import 'package:addis_cupping/core/draft.dart';
import 'package:addis_cupping/core/lot.dart';
import 'package:addis_cupping/core/words.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json, Protocol;
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

void main() {
  test('the same table keeps its id, and a changed table gets a new one', () {
    late Json kept;
    final draft = SessionDraft(name: 'Friday table', keep: (json) => kept = json);
    final first = draft.toRequest(Protocol.fromJson(cva), (_) => null);
    expect(
      first['id'],
      matches(RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-')),
    );
    expect(draft.toRequest(Protocol.fromJson(cva), (_) => null), first);
    // Also after Android closed the app in between.
    final again = SessionDraft(name: 'Other', keep: (_) {}, saved: kept);
    expect(again.toRequest(Protocol.fromJson(cva), (_) => null), first);
    again.change(() => again.coffees.first.name = 'Uraga');
    expect(again.toRequest(Protocol.fromJson(cva), (_) => null)['id'], isNot(first['id']));
  });

  test('describes the coffees only with a form that rates the same parts', () {
    late Json kept;
    final draft = SessionDraft(name: 'Table', keep: (json) => kept = json);
    bool asks(Json form) =>
        draft.toRequest(Protocol.fromJson(form), (_) => null)['describes'] as bool;
    expect(asks(cva), isFalse);
    draft.change(() => draft.describes = true);
    expect(asks(cva), isTrue);
    expect(asks(sca), isFalse);
    expect(SessionDraft(name: '', keep: (_) {}, saved: kept).describes, isTrue);
  });

  test('says what is missing', () {
    final draft = SessionDraft(name: ' ', keep: (_) {});
    expect(draft.missing, 'Give the session a name.');
    draft.name = 'Table';
    draft.coffees.first.name = 'Uraga';
    expect(draft.missing, 'Give coffee 2 a name, or remove it.');
    draft.coffees.removeRange(1, 3);
    expect(draft.missing, 'Choose who will cup.');
    draft.toggleCupper('hanna');
    expect(draft.missing, isNull);
  });

  test('a lot takes the first empty place, once, and only its id is sent', () {
    late Json kept;
    final draft = SessionDraft(name: 'Table', keep: (json) => kept = json);
    draft.coffees.first.name = 'Typed';
    final lot = Lot.fromJson({
      ...LotDraft.fresh(DateTime(2026, 12)).check().fields ?? const {},
      'name': 'Kochere',
      for (final key in ['region', 'place', 'station', 'variety', 'reference', 'remarks']) key: '',
      'process': 'washed',
      'bagKg': 60,
      'id': 'l1',
      'isAway': false,
    });
    draft
      ..addLot(lot)
      ..addLot(lot);
    expect([for (final coffee in draft.coffees) coffee.name], ['Typed', 'Kochere', '']);
    final again = SessionDraft(name: '', keep: (_) {}, saved: kept);
    expect(
      (again.toRequest(Protocol.fromJson(cva), (_) => null)['coffees'] as List<dynamic>).take(2),
      [
        {'name': 'Typed', 'origin': '', 'process': 'washed'},
        {'lotId': 'l1', 'roastId': null},
      ],
    );
  });

  test('still reads a table that was kept before there were lots', () {
    final draft = SessionDraft(
      name: '',
      keep: (_) {},
      saved: {
        'name': 'Old table',
        'protocolId': null,
        'coffees': [
          {'name': 'Uraga', 'origin': 'Guji', 'process': 'natural'},
        ],
        'cupperIds': ['hanna'],
        'sentId': null,
        'sentTable': null,
      },
    );
    expect(draft.name, 'Old table');
    expect(draft.coffees.single.lotId, isNull);
  });

  test('starts empty when the saved table cannot be read', () {
    final draft = SessionDraft(name: 'Table', keep: (_) {}, saved: {'coffees': 'broken'});
    expect(draft.coffees, hasLength(3));
  });

  test('gives a PDF a name that every phone accepts', () {
    expect(pdfName('Lot 1/2: "A"', 'cupping report'), 'Lot 1-2- -A- cupping report.pdf');
  });

  test('the next table starts with the bowls of the last one', () async {
    final phone = Phone(FakeServer(role: 'judge'));
    await phone.account.signIn('hanna@lab.et', 'right password');
    final lab = phone.account.lab!;
    addTearDown(lab.dispose);
    await lab.protocols.load();
    final draft = lab.openDraft();
    expect(draft.recipe.recipe.milliliters, 150);
    draft.coffees.removeRange(1, 3);
    draft.coffees.first.name = 'Uraga';
    draft
      ..toggleCupper('hanna')
      ..change(() => draft.recipe.setBowl('240'));
    // Also after Android closed the app in between.
    expect(lab.openDraft().recipe.grams, '13.2');
    expect((await lab.setTable(draft)).problem, isNull);
    expect(lab.openDraft().recipe.recipe.milliliters, 240);
  });
}
