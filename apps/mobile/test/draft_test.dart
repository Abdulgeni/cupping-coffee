import 'package:addis_cupping/core/draft.dart';
import 'package:addis_cupping/core/models.dart';
import 'package:addis_cupping/core/words.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('the same table keeps its id, and a changed table gets a new one', () {
    late Json kept;
    final draft = SessionDraft(name: 'Friday table', keep: (json) => kept = json);
    final first = draft.toRequest('cva-affective');
    expect(
      first['id'],
      matches(RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-')),
    );
    expect(draft.toRequest('cva-affective'), first);
    // Also after Android closed the app in between.
    final again = SessionDraft(name: 'Other', keep: (_) {}, saved: kept);
    expect(again.toRequest('cva-affective'), first);
    again.change(() => again.coffees.first.name = 'Uraga');
    expect(again.toRequest('cva-affective')['id'], isNot(first['id']));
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

  test('starts empty when the saved table cannot be read', () {
    final draft = SessionDraft(name: 'Table', keep: (_) {}, saved: {'coffees': 'broken'});
    expect(draft.coffees, hasLength(3));
  });

  test('gives a report a name that every phone accepts', () {
    final coffee = Identity.fromJson({'name': 'Lot 1/2: "A"', 'origin': '', 'process': 'washed'});
    expect(reportName(coffee), 'Lot 1-2- -A- cupping report.pdf');
  });
}
