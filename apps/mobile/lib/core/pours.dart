import 'package:clock/clock.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter/foundation.dart';

import 'api.dart';
import 'files.dart';
import 'loader.dart';
import 'models.dart';
import 'table_clock.dart';

typedef _Tap = ({String sessionId, DateTime at});

/// The taps on "Water is in". A tap counts from its own moment, also when the server hears
/// of it later, so the clock of a table works without internet.
final class Pours extends ChangeNotifier {
  Pours({required this._api, required this._files, required this._key, required this._detail}) {
    final saved = _files.read(_key);
    try {
      for (final MapEntry(key: coffeeId, :value) in (saved ?? const {}).entries) {
        final tap = value as Json;
        _taps[coffeeId] = (
          sessionId: tap['sessionId'] as String,
          at: DateTime.fromMillisecondsSinceEpoch(tap['at'] as int),
        );
      }
    } on TypeError {
      _files.delete(_key);
    }
  }

  static const _problems = {
    404: 'You are not at this table any more.',
    423: 'The scoring is closed.',
  };

  final Api _api;
  final Files _files;
  final String _key;
  final Loader<SessionDetail> Function(String sessionId) _detail;

  /// By coffee. The time is the one of this phone.
  final Map<String, _Tap> _taps = {};
  bool _isDisposed = false;
  Future<void>? _busy;

  /// Why the server refused the last tap, in words.
  String? refusal;

  bool get hasWaiting => _taps.isNotEmpty;
  bool isWaiting(String sessionId) => _taps.values.any((tap) => tap.sessionId == sessionId);

  /// The table with the taps of this phone, on the time of the server.
  List<Bowls> table(SessionDetail session) => [
    for (final (:id, :code, identity: _, roast: _, :pouredAt) in session.coffees)
      (id: id, code: code, pouredAt: pouredAt ?? _taps[id]?.at.add(_api.ahead)),
  ];

  void pour(String sessionId, String coffeeId) {
    refusal = null;
    _taps[coffeeId] = (sessionId: sessionId, at: clock.now());
    _changed();
    send();
  }

  /// For a tap on the wrong coffee. Null when it worked, or else what went wrong.
  Future<String?> undo(String sessionId, String coffeeId) async {
    if (_taps.remove(coffeeId) != null) {
      // When it is on its way already, [_send] takes it back.
      _changed();
      return null;
    }
    final answer = await _api.send('DELETE', _path(sessionId, coffeeId));
    if (!answer.ok) return problem(answer.status, _problems);
    await _follow(sessionId, coffeeId, isPoured: false);
    return null;
  }

  Future<void> send() => _busy ??= _send().whenComplete(() => _busy = null);

  Future<void> _send() async {
    while (!_isDisposed && _taps.isNotEmpty) {
      final MapEntry(key: coffeeId, value: tap) = _taps.entries.first;
      final ago = clock.now().difference(tap.at).inMilliseconds;
      final answer = await _api.send(
        'POST',
        _path(tap.sessionId, coffeeId),
        body: {'ago': ago < 0 ? 0 : ago},
      );
      if (_isDisposed) return;
      final wasTakenBack = _taps[coffeeId] != tap;
      if (answer.ok && wasTakenBack) {
        await _api.send('DELETE', _path(tap.sessionId, coffeeId));
        await _follow(tap.sessionId, coffeeId, isPoured: false);
        continue;
      }
      if (answer.ok) {
        // Until the session has it, the tap stays here, or the clock would jump back.
        if (!await _follow(tap.sessionId, coffeeId, isPoured: true)) return;
      } else if (const {400, 403, 404, 423}.contains(answer.status)) {
        refusal = problem(answer.status, _problems);
      } else {
        return;
      }
      if (_taps[coffeeId] == tap) _taps.remove(coffeeId);
      _changed();
    }
  }

  /// Loads the session until it says what the server just did. A load that was on its way
  /// before that still has the old answer, so the second one counts.
  Future<bool> _follow(String sessionId, String coffeeId, {required bool isPoured}) async {
    final loader = _detail(sessionId);
    for (var i = 0; i < 2; i++) {
      await loader.load();
      final found = loader.value?.coffees.where((coffee) => coffee.id == coffeeId).firstOrNull;
      if (loader.failure == null && (found?.pouredAt != null) == isPoured) return true;
    }
    return false;
  }

  String _path(String sessionId, String coffeeId) =>
      '/v1/sessions/$sessionId/coffees/$coffeeId/pour';

  void _changed() {
    if (_isDisposed) return;
    _files.write(_key, {
      for (final MapEntry(key: coffeeId, value: tap) in _taps.entries)
        coffeeId: {'sessionId': tap.sessionId, 'at': tap.at.millisecondsSinceEpoch},
    });
    notifyListeners();
  }

  @override
  void dispose() {
    _isDisposed = true;
    super.dispose();
  }
}
