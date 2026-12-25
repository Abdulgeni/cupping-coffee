import 'package:addis_cupping/core/api.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'helpers.dart';

void main() {
  test('keeps only the login from the cookies, and sends it back', () async {
    final seen = <String?>[];
    final api = Api(
      base: 'https://lab.test',
      client: MockClient((request) async {
        seen.add(request.headers['cookie']);
        return http.Response(
          '{}',
          200,
          headers: {'set-cookie': 'other=1; Path=/,${FakeServer.cookie}; Path=/; Secure'},
        );
      }),
    );
    await api.get('/v1/me');
    await api.get('/v1/me');
    expect(seen, [null, FakeServer.cookie]);
  });

  test('a page that is not ours counts as no answer', () async {
    final api = Api(
      base: 'https://lab.test',
      client: MockClient((_) async => http.Response('<html>Wi-Fi login</html>', 200)),
    );
    expect((await api.get('/v1/me')).status, 0);
  });

  test('signs in, and opens again later without internet', () async {
    final server = FakeServer();
    final phone = Phone(server);
    await phone.account.start();
    expect(await phone.account.signIn('hanna@lab.et', 'wrong'), contains('not right'));
    expect(phone.vault.login, isNull);
    expect(await phone.account.signIn(' hanna@lab.et ', 'right password'), isNull);
    expect(phone.account.lab?.member.name, 'Hanna');

    server.isOnline = false;
    final again = phone.openAgain();
    await again.account.start();
    expect(again.account.lab?.member.name, 'Hanna');
  });

  test('signs in with Google, and accepts that somebody changes their mind', () async {
    final invited = Phone(FakeServer());
    expect(await invited.account.signInWithGoogle('web-id'), isNull);
    expect(invited.account.lab?.member.name, 'Hanna');

    final stranger = Phone(FakeServer(), google: 'google says somebody else');
    expect(await stranger.account.signInWithGoogle('web-id'), contains('not in the team'));
    final undecided = Phone(FakeServer(), google: null);
    expect(await undecided.account.signInWithGoogle('web-id'), isNull);
    expect(undecided.account.lab, isNull);
  });

  test('goes back to the sign-in page when the server ends the login', () async {
    final server = FakeServer();
    final phone = Phone(server);
    await phone.account.signIn('hanna@lab.et', 'right password');
    server.isLoginGood = false;
    await phone.account.lab!.refresh();
    expect(phone.account.lab, isNull);
    expect(phone.account.hasExpired, isTrue);
    expect(phone.vault.login, isNull);
  });

  test('leaves nothing on the phone after signing out', () async {
    final phone = Phone(FakeServer());
    await phone.account.signIn('hanna@lab.et', 'right password');
    await phone.account.lab!.refresh();
    expect(phone.account.files.names, isNotEmpty);
    await phone.account.signOut();
    expect(phone.account.files.names, isEmpty);
    expect(phone.vault.login, isNull);
  });
}
