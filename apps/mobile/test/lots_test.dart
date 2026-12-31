import 'package:addis_cupping/core/lot.dart';
import 'package:addis_cupping/core/lots.dart';
import 'package:addis_cupping/core/words.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

Json _fields(String name) =>
    (LotDraft.fresh(DateTime(2026, 12, 26))..['name'] = name).check().fields!;

void main() {
  late FakeServer server;
  late Phone phone;
  final opened = <Lots>[];
  Lots open(Phone phone) {
    phone.account.api.cookie = FakeServer.cookie;
    final lots = Lots(api: phone.account.api, files: phone.account.files, prefix: 'hanna');
    opened.add(lots);
    return lots;
  }

  setUp(() {
    server = FakeServer(role: 'judge');
    phone = Phone(server);
  });
  tearDown(() {
    for (final lots in opened) {
      lots.dispose();
    }
    opened.clear();
  });
  String? nameOnServer(String id) => server.lots[id]?['name'] as String?;

  test('a lot survives a restart without internet, and is sent once', () async {
    server.isOnline = false;
    final id = open(phone).add(_fields('Bensa'));
    await Future<void>.delayed(Duration.zero);

    final again = open(phone.openAgain());
    expect(again.isWaiting(id), isTrue);
    expect(again.all.first.lot.name, 'Bensa');
    await again.load();
    expect(again.isWaiting(id), isTrue);

    server.isOnline = true;
    await again.load();
    expect(again.isWaiting(id), isFalse);
    expect(again.all.map((item) => item.lot.name), ['Kochere Hafursa', 'Bensa']);
    expect(server.lots, hasLength(2));
  });

  test('newer words follow when the answer to the first try got lost', () async {
    final lots = open(phone);
    server.losesAnswers = true;
    final id = lots.add(_fields('Bensa'));
    await lots.send();
    expect(nameOnServer(id), 'Bensa');
    expect(lots.isWaiting(id), isTrue);

    expect(await lots.change(id, _fields('Bensa Bombe')), isNull);
    await lots.send();
    server.losesAnswers = false;
    await lots.send();
    expect(nameOnServer(id), 'Bensa Bombe');
    expect(lots.isWaiting(id), isFalse);
  });

  test('sends what was added or changed while another lot was on its way', () async {
    final lots = open(phone);
    final first = lots.add(_fields('First'));
    final second = lots.add(_fields('Second'));
    await lots.change(first, _fields('First, changed'));
    await lots.send();
    expect([nameOnServer(first), nameOnServer(second)], ['First, changed', 'Second']);
    expect(lots.hasWaiting, isFalse);
  });

  test('keeps a refused lot, says why, and sends it again only when it changes', () async {
    final lots = open(phone);
    server.lotRefusal = 400;
    final id = lots.add(_fields('Bensa'));
    await lots.send();
    expect(lots.refusalOf(id), contains('did not work'));
    final before = server.calls.length;
    await lots.send();
    expect(server.calls, hasLength(before));

    server.lotRefusal = null;
    await lots.change(id, _fields('Bensa Bombe'));
    await lots.send();
    expect(nameOnServer(id), 'Bensa Bombe');
  });

  test('says what is wrong in the form', () {
    LotDraft draft(Map<String, String> texts) =>
        LotDraft({'name': 'Bensa', 'process': 'washed', 'bagKg': '60', ...texts});
    expect(draft({'name': ' '}).check().problem, 'Give the lot a name.');
    expect(
      draft({'altitudeFrom': '2200', 'altitudeTo': '1950'}).check().problem,
      startsWith('Put the lower altitude first'),
    );
    expect(draft({'altitudeTo': '1950'}).check().problem, startsWith('Put the lower'));
    expect(draft({'bags': '1.5'}).check().problem, contains('a whole number from 0 to 100000'));
    expect(draft({'moisture': '200'}).check().problem, contains('from 0 to 100'));
    expect(draft({'bagKg': ''}).check().problem, 'Fill in the kilos in one bag.');
    final (:fields, :problem) = draft({'moisture': '10,8', 'grade': ''}).check();
    expect(problem, isNull);
    expect(fields, containsPair('moisture', 10.8));
    expect(fields, containsPair('grade', null));
  });

  test('changing a lot starts from its own words', () {
    final lot = Lot.fromJson({...server.lots['a1b2c3']!, 'id': 'a1b2c3'});
    final fields = LotDraft.of(lot).check().fields!;
    expect(fields, {...server.lots['a1b2c3']!}..remove('isAway'));
    expect(lot.facts.first, ('Station or farm', 'Hafursa washing station'));
    expect(lot.stock, '120 bags, 7,200 kg');
    // The website finds the same cup with the same number.
    expect(lot.bowlCode, '${0xa1b2c3}');
    const id = '5a3b1e00-0001-4000-8000-000000000007';
    expect(Lot.fromJson({...server.lots['a1b2c3']!, 'id': id}).bowlCode, '7');
  });

  test('writes numbers and harvests as buyers know them', () {
    expect([amount(7200), amount(10.8), amount(999.96)], ['7,200', '10.8', '1,000']);
    expect([harvestName(2026), harvestName(2099)], ['2026/27', '2099/00']);
    expect([harvestOf(DateTime(2026, 12)), harvestOf(DateTime(2027, 3))], [2026, 2026]);
  });
}
