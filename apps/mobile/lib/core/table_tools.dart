import 'package:flutter/services.dart';

/// Things that only Android itself can do. The other side is in `MainActivity.kt`.
abstract final class TableTools {
  static const channel = MethodChannel('addis/table');
  static int _users = 0;

  /// Keeps the screen on until every screen that asked for it is closed.
  static void stayAwake() {
    if (_users++ == 0) _call('awake', true);
  }

  static void maySleep() {
    if (--_users == 0) _call('awake', false);
  }

  /// Two short beeps, at the loudness of the alarm.
  static void chime() => _call('chime');

  static Future<void> _call(String method, [Object? argument]) async {
    try {
      await channel.invokeMethod<void>(method, argument);
    } on MissingPluginException {
      // In a test, or on another kind of phone. The screen says everything too.
    } on PlatformException {
      // No sound right now.
    }
  }
}
