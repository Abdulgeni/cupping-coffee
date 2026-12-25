import 'dart:typed_data';

/// Gives something to another app on the phone.
abstract interface class Sharing {
  Future<void> text(String text);
  Future<void> pdf(Uint8List file, String name);
}
