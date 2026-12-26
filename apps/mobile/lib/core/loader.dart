import 'dart:async';

import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter/foundation.dart';

import 'api.dart';
import 'files.dart';

/// Reads something from the server and keeps the last good version on the phone.
final class Loader<T> extends ChangeNotifier {
  Loader({
    required this._api,
    required this._files,
    required this.path,
    required this._key,
    required this._parse,
  }) {
    final saved = _files.read(_key);
    if (saved == null) return;
    try {
      value = _parse(saved['data'] as Json);
      savedAt = DateTime.parse(saved['at'] as String);
    } on Object {
      // An older version of the app kept it in another shape.
      _files.delete(_key);
    }
  }

  final Api _api;
  final Files _files;
  final String path;
  final String _key;
  final T Function(Json) _parse;

  T? value;

  /// When [value] came from the server.
  DateTime? savedAt;

  /// Why the last try failed. Null after a good one.
  int? failure;
  bool isLoading = false;

  /// The answer takes long: the free server is probably waking up.
  bool isSlow = false;
  bool _isDisposed = false;
  Future<void>? _busy;

  bool get isMissing => failure == 404;

  Future<void> load() => _busy ??= _load().whenComplete(() => _busy = null);

  Future<void> _load() async {
    // A screen may start this while it is being built, when no other screen can change yet.
    await Future<void>.value();
    if (_isDisposed) return;
    isLoading = true;
    _tell();
    final slow = Timer(const Duration(seconds: 5), () {
      isSlow = true;
      _tell();
    });
    final answer = await _api.get(path);
    slow.cancel();
    isLoading = false;
    isSlow = false;
    failure = answer.ok ? null : answer.status;
    if (answer.data case final Json data when answer.ok) {
      value = _parse(data);
      savedAt = DateTime.now();
      _files.write(_key, {'at': savedAt!.toIso8601String(), 'data': data});
    } else if (isMissing) {
      value = null;
      _files.delete(_key);
    }
    _tell();
  }

  void _tell() {
    if (!_isDisposed) notifyListeners();
  }

  @override
  void dispose() {
    _isDisposed = true;
    super.dispose();
  }
}
