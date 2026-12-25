import 'dart:convert';

import 'package:cupping_protocols/cupping_protocols.dart' show Flavors;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';

import 'app.dart';
import 'core/account.dart';
import 'core/api.dart';
import 'core/files.dart';
import 'phone.dart';

/// Another server for a test: flutter run --dart-define=SERVER=http://192.168.1.5:3000
const _server = String.fromEnvironment(
  'SERVER',
  defaultValue: 'https://addis-cupping.onrender.com',
);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final flavors = jsonDecode(await rootBundle.loadString('assets/flavors.json')) as List<dynamic>;
  final account = Account(
    api: Api(base: _server),
    files: Files(await getApplicationSupportDirectory()),
    vault: const PhoneVault(),
    askGoogle: askGoogle,
  );
  runApp(
    CuppingApp(account: account, flavors: Flavors.fromJson(flavors), sharing: const PhoneSharing()),
  );
  await account.start();
}
