import 'package:clock/clock.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

void main() {
  late FakeServer server;
  late Phone phone;
  setUp(() async {
    server = FakeServer();
    phone = Phone(server);
    await phone.account.signIn('hanna@lab.et', 'right password');
    await phone.account.lab!.detail('s1').load();
  });
  tearDown(() => phone.account.lab?.dispose());

  test('two quick taps both reach the server', () async {
    final pours = phone.account.lab!.pours
      ..pour('s1', 'c1')
      ..pour('s1', 'c2');
    await pours.send();
    expect(server.poured.keys, ['c1', 'c2']);
    expect(pours.hasWaiting, isFalse);
  });

  test('a tap survives when Android closes the app', () async {
    server.isOnline = false;
    final start = DateTime.now();
    await withClock(Clock.fixed(start), () async {
      phone.account.lab!.pours.pour('s1', 'c1');
      await phone.account.lab!.pours.send();
    });
    expect(phone.account.lab!.hasUnsent, isTrue);
    phone.account.lab!.dispose();

    phone = phone.openAgain();
    server.isOnline = true;
    await phone.account.start();
    await withClock(
      Clock.fixed(start.add(const Duration(minutes: 5))),
      () => phone.account.lab!.pours.send(),
    );
    // The server counts back from the time at which it hears of it.
    expect(server.poured['c1']!.difference(start).inMilliseconds, 0);
  });

  test('a tap that is taken back on its way does not stay on the server', () async {
    final pours = phone.account.lab!.pours..pour('s1', 'c1');
    final sending = pours.send();
    await pours.undo('s1', 'c1');
    await sending;
    expect(server.poured, isEmpty);
    expect(pours.table(phone.account.lab!.detail('s1').value!).first.pouredAt, isNull);
  });

  test('says why the server refused', () async {
    server.isRevealed = true;
    final pours = phone.account.lab!.pours..pour('s1', 'c1');
    await pours.send();
    expect((pours.refusal, pours.hasWaiting), ('The scoring is closed.', false));
  });
}
