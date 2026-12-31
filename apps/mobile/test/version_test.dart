import 'dart:io';

import 'package:addis_cupping/core/version.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('the app shows the version that is released, and the release has its words', () {
    expect(File('pubspec.yaml').readAsStringSync(), contains('\nversion: $appVersion+'));
    expect(File('../../docs/releases/v$appVersion.md').existsSync(), isTrue);
  });
}
