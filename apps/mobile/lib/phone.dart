import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:share_plus/share_plus.dart';

import 'core/account.dart';
import 'core/sharing.dart';

/// The parts that only work on a real phone.

final class PhoneVault implements Vault {
  const PhoneVault();

  static const _storage = FlutterSecureStorage();
  static const _key = 'login';

  @override
  Future<String?> read() async {
    try {
      return await _storage.read(key: _key);
    } on PlatformException {
      // Android lost the key, for example after moving to a new phone. Sign in again.
      return null;
    }
  }

  @override
  Future<void> write(String? login) async {
    try {
      await _storage.write(key: _key, value: login);
    } on PlatformException {
      // The person stays signed in until the app closes.
    }
  }
}

/// Opens Android's own list: Telegram, email, WhatsApp and so on.
final class PhoneSharing implements Sharing {
  const PhoneSharing();

  @override
  Future<void> text(String text) => SharePlus.instance.share(ShareParams(text: text));

  @override
  Future<void> pdf(Uint8List file, String name) => SharePlus.instance.share(
    ShareParams(
      files: [XFile.fromData(file, mimeType: 'application/pdf')],
      fileNameOverrides: [name],
    ),
  );
}

Future<void>? _ready;

Future<String?> askGoogle(String clientId) async {
  final google = GoogleSignIn.instance;
  await (_ready ??= google.initialize(serverClientId: clientId));
  try {
    final person = await google.authenticate();
    return person.authentication.idToken;
  } on GoogleSignInException catch (error) {
    if (error.code == GoogleSignInExceptionCode.canceled) return null;
    rethrow;
  }
}
