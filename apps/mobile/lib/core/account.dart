import 'package:flutter/foundation.dart';

import 'api.dart';
import 'files.dart';
import 'lab.dart';
import 'models.dart';

/// Where the login is kept. On the phone this is Android's own encrypted storage.
abstract interface class Vault {
  Future<String?> read();
  Future<void> write(String? login);
}

/// Asks Google who somebody is. Null when they changed their mind.
typedef AskGoogle = Future<String?> Function(String clientId);

final class Account extends ChangeNotifier {
  Account({
    required this.api,
    required this.files,
    required this._vault,
    required this._askGoogle,
  }) {
    api.onSignedOut = _expire;
  }

  final Api api;
  final Files files;
  final Vault _vault;
  final AskGoogle _askGoogle;

  bool isStarting = true;

  /// The lab of the person who is signed in. Null when nobody is.
  Lab? lab;

  /// True after the server ended the login, so the sign-in page can say why.
  bool hasExpired = false;

  /// Opens the app without waiting for the internet.
  Future<void> start() async {
    api.cookie = await _vault.read();
    final saved = files.read('member');
    if (api.cookie != null && saved != null) {
      lab = Lab(api: api, files: files, member: Member.fromJson(saved));
    }
    isStarting = false;
    notifyListeners();
    if (lab != null) await _refresh();
  }

  /// Null when it worked, or else what went wrong.
  Future<String?> signIn(String email, String password) => _enter(
    {'email': email.trim(), 'password': password},
    '/auth/sign-in/email',
    {
      401: 'The email or the password is not right.',
      403: 'The email or the password is not right.',
    },
  );

  Future<String?> signInWithGoogle(String clientId) async {
    final String? token;
    try {
      token = await _askGoogle(clientId);
    } on Exception {
      return 'Google did not answer. Try again, or use your password.';
    }
    if (token == null) return null;
    const notInvited = 'This Google account is not in the team. Ask your lab admin for an invite.';
    return _enter(
      {
        'provider': 'google',
        'idToken': {'token': token},
      },
      '/auth/sign-in/social',
      {400: notInvited, 401: notInvited, 403: notInvited, 422: notInvited},
    );
  }

  Future<String?> _enter(Object body, String path, Map<int, String> known) async {
    api.cookie = null;
    final answer = await api.send('POST', path, body: body);
    if (!answer.ok || api.cookie == null) return problem(answer.ok ? 0 : answer.status, known);
    final failure = await _refresh();
    if (failure != null) return problem(failure);
    await _vault.write(api.cookie);
    return null;
  }

  /// Asks the server who this is. The status when it did not say.
  Future<int?> _refresh() async {
    final answer = await api.get('/v1/me');
    if (!answer.ok) return answer.status;
    final member = Member.fromJson(answer.data! as Map<String, dynamic>);
    files.write('member', member.toJson());
    hasExpired = false;
    if (lab == null || lab!.member.id != member.id || lab!.member.name != member.name) {
      lab?.dispose();
      lab = Lab(api: api, files: files, member: member);
    }
    notifyListeners();
    return null;
  }

  /// Leaves this phone clean. Sheets that were not sent are lost, so ask first.
  Future<void> signOut() async {
    final leaving = lab;
    if (leaving == null) return;
    lab = null;
    notifyListeners();
    leaving.dispose();
    leaving.forgetEverything();
    files.delete('member');
    await api.send('POST', '/auth/sign-out', body: const {}, timeout: const Duration(seconds: 10));
    api.cookie = null;
    await _vault.write(null);
  }

  /// The server ended the login. The sheets stay here for the next sign-in.
  void _expire() {
    if (lab == null) return;
    lab!.dispose();
    lab = null;
    hasExpired = true;
    api.cookie = null;
    _vault.write(null);
    notifyListeners();
  }
}
