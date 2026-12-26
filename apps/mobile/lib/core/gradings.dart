import 'package:clock/clock.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter/foundation.dart';

import 'api.dart';
import 'files.dart';
import 'green.dart';
import 'lots.dart';
import 'new_id.dart';

const _problems = {
  403: 'Only judges and admins can grade green beans.',
  404: 'This lot does not exist any more.',
};

typedef _Waiting = ({String lotId, DateTime at, Green green, int? refusal});

/// Gradings of green beans that were made on this phone. They are kept until the server has
/// them, because a store or a washing station often has no internet.
final class Gradings extends ChangeNotifier {
  Gradings({required this._api, required this._files, required this._prefix, required this._lots}) {
    try {
      for (final MapEntry(key: id, :value) in (_files.read(_key) ?? const {}).entries) {
        final saved = value as Json;
        _waiting[id] = (
          lotId: saved['lotId'] as String,
          at: DateTime.fromMillisecondsSinceEpoch(saved['at'] as int),
          green: Green.fromJson(saved['green'] as Json),
          refusal: saved['refusal'] as int?,
        );
      }
    } on TypeError {
      _files.delete(_key);
    }
    _lots.addListener(_follow);
  }

  final Api _api;
  final Files _files;
  final String _prefix;
  final Lots _lots;

  /// By id, and the oldest first.
  final Map<String, _Waiting> _waiting = {};
  bool _isDisposed = false;
  Future<void>? _busy;

  String get _key => '$_prefix:gradings';
  String _draftKey(String lotId, {required bool isCorrection}) =>
      '$_prefix:grade-draft:$lotId${isCorrection ? ':correction' : ''}';

  bool get hasWaiting => _waiting.isNotEmpty;

  /// The ones for a lot that the server does not have. Newest first.
  List<Grading> waitingFor(String lotId) => [
    for (final MapEntry(key: id, value: waiting) in _waiting.entries.toList().reversed)
      if (waiting.lotId == lotId)
        Grading(id: id, gradedAt: waiting.at.add(_api.ahead), green: waiting.green),
  ];

  /// Why the server refused a grading, in words.
  String? refusalOf(String id) => switch (_waiting[id]?.refusal) {
    null => null,
    final status => problem(status, _problems),
  };

  /// Keeps a grading on the phone and sends it. It is safe as soon as this returns.
  void add(String lotId, Green green) {
    _waiting[newId()] = (lotId: lotId, at: clock.now(), green: green, refusal: null);
    _changed();
    send();
  }

  void discard(String id) {
    if (_waiting.remove(id) != null) _changed();
  }

  /// For a lot that never reached the server and is thrown away.
  void discardFor(String lotId) {
    _waiting.removeWhere((_, waiting) => waiting.lotId == lotId);
    _changed();
  }

  /// A grading can only go after its lot.
  MapEntry<String, _Waiting>? get _next => _waiting.entries
      .where((entry) => entry.value.refusal == null && !_lots.isWaiting(entry.value.lotId))
      .firstOrNull;

  void _follow() {
    if (!_isDisposed && _next != null) send();
  }

  Future<void> send() => _busy ??= _send().whenComplete(() => _busy = null);

  Future<void> _send() async {
    // Not at once, for the same reason as in the loader.
    await Future<void>.value();
    while (!_isDisposed) {
      final next = _next;
      if (next == null) return;
      final MapEntry(key: id, value: (:lotId, :at, :green, refusal: _)) = next;
      final ago = clock.now().difference(at).inMilliseconds;
      final answer = await _api.send(
        'POST',
        '/v1/lots/${Uri.encodeComponent(lotId)}/gradings',
        body: {'id': id, 'ago': ago < 0 ? 0 : ago, 'green': green.toJson()},
      );
      if (_isDisposed) return;
      if (answer.ok) {
        // Until the lot has it, it stays here, or it would vanish from the screen.
        if (!await _lotHas(lotId, id)) return;
        _waiting.remove(id);
      } else if (const {400, 403, 404, 409, 422}.contains(answer.status)) {
        if (!_waiting.containsKey(id)) continue;
        _waiting[id] = (lotId: lotId, at: at, green: green, refusal: answer.status);
      } else {
        return;
      }
      _changed();
    }
  }

  /// A load that was on its way before has the old answer, so the second one counts.
  Future<bool> _lotHas(String lotId, String id) async {
    final loader = _lots.detail(lotId);
    for (var i = 0; i < 2; i++) {
      await loader.load();
      final hasIt = loader.value?.gradings.any((grading) => grading.id == id) ?? false;
      if (loader.failure == null && hasIt) {
        if (!_isDisposed) await _lots.inStore.load();
        return true;
      }
    }
    return false;
  }

  /// A form that was not saved yet, for when Android closes the app in between.
  GreenDraft? draftOf(String lotId, {required bool isCorrection}) {
    final saved = _files.read(_draftKey(lotId, isCorrection: isCorrection));
    if (saved == null) return null;
    try {
      return GreenDraft(saved.cast<String, String>().map(MapEntry.new));
    } on TypeError {
      return null;
    }
  }

  void keepDraft(String lotId, GreenDraft draft, {required bool isCorrection}) =>
      _files.write(_draftKey(lotId, isCorrection: isCorrection), draft.texts);
  void forgetDraft(String lotId, {required bool isCorrection}) =>
      _files.delete(_draftKey(lotId, isCorrection: isCorrection));

  void _changed() {
    if (_isDisposed) return;
    _files.write(_key, {
      for (final MapEntry(key: id, value: waiting) in _waiting.entries)
        id: {
          'lotId': waiting.lotId,
          'at': waiting.at.millisecondsSinceEpoch,
          'green': waiting.green.toJson(),
          'refusal': waiting.refusal,
        },
    });
    notifyListeners();
  }

  @override
  void dispose() {
    _isDisposed = true;
    _lots.removeListener(_follow);
    super.dispose();
  }
}
