import 'package:clock/clock.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter/foundation.dart';

import 'api.dart';
import 'files.dart';
import 'lot.dart';
import 'lots.dart';

/// Something about a lot that waits on this phone. [at] is when it happened, on the clock of
/// this phone. [refusal] says why the server does not want it.
typedef Waiting<T> = ({String lotId, DateTime at, T value, int? refusal});

/// Things that were written down about lots on this phone. They are kept until the server has
/// them, because a store or a washing station often has no internet.
abstract class LotOutbox<T> extends ChangeNotifier {
  LotOutbox({
    required this.api,
    required this.files,
    required this.prefix,
    required this.lots,
    required this.name,
    required this.valueKey,
    this.after = const [],
  }) {
    try {
      for (final MapEntry(key: id, :value) in (files.read(_key) ?? const {}).entries) {
        final saved = value as Json;
        _waiting[id] = (
          lotId: saved['lotId'] as String,
          at: DateTime.fromMillisecondsSinceEpoch(saved['at'] as int),
          value: read(saved[valueKey] as Json),
          refusal: saved['refusal'] as int?,
        );
      }
    } on TypeError {
      files.delete(_key);
    }
    for (final before in [lots, ...after]) {
      before.addListener(_follow);
    }
  }

  @protected
  final Api api;
  @protected
  final Files files;
  @protected
  final String prefix;
  @protected
  final Lots lots;

  /// The name of the file on this phone, and of the value in it.
  @protected
  final String name;
  @protected
  final String valueKey;

  /// What has to reach the server first, because these things build on it.
  @protected
  final List<LotOutbox<Object?>> after;

  /// By id, and the oldest first.
  final Map<String, Waiting<T>> _waiting = {};
  bool _isDisposed = false;
  Future<void>? _busy;

  @protected
  T read(Json json);
  @protected
  Json write(T value);
  @protected
  ({String method, String path, Json body}) request(String id, Waiting<T> waiting, int ago);

  /// Whether the server's version of the lot has this already.
  @protected
  bool isIn(LotDetail lot, String id, Waiting<T> waiting);
  @protected
  Map<int, String> get problems;

  String get _key => '$prefix:$name';

  bool get hasWaiting => _waiting.isNotEmpty;

  /// The ones for a lot that the server does not have. Newest first.
  @protected
  List<MapEntry<String, Waiting<T>>> of(String lotId) => [
    for (final entry in _waiting.entries.toList().reversed)
      if (entry.value.lotId == lotId) entry,
  ];

  /// Why the server refused something, in words.
  String? refusalOf(String id) => switch (_waiting[id]?.refusal) {
    null => null,
    final status => problem(status, problems),
  };

  /// Keeps something on the phone and sends it. It is safe as soon as this returns.
  @protected
  void put(String id, String lotId, DateTime at, T value) {
    _waiting[id] = (lotId: lotId, at: at, value: value, refusal: null);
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

  /// Whether this phone has something new about this lot that the server did not refuse.
  bool hasNewFor(String lotId) => of(lotId).any((entry) => entry.value.refusal == null);

  /// It can only go after its lot, and after what it builds on.
  bool _mayGo(Waiting<T> waiting) =>
      waiting.refusal == null &&
      !lots.isWaiting(waiting.lotId) &&
      !after.any((before) => before.hasNewFor(waiting.lotId));

  MapEntry<String, Waiting<T>>? get _next =>
      _waiting.entries.where((entry) => _mayGo(entry.value)).firstOrNull;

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
      final MapEntry(key: id, value: waiting) = next;
      final ago = clock.now().difference(waiting.at).inMilliseconds;
      final (:method, :path, :body) = request(id, waiting, ago < 0 ? 0 : ago);
      final answer = await api.send(method, path, body: body);
      if (_isDisposed) return;
      final isRefused = const {400, 403, 404, 409, 422, 423}.contains(answer.status);
      if (!answer.ok && !isRefused) return;
      // Until the lot has it, it stays here, or it would vanish from the screen.
      if (answer.ok && !await _lotHas(id, waiting)) return;
      // It was changed or thrown away here in the meantime. The next round sends that.
      if (_waiting[id] != waiting) continue;
      if (answer.ok) {
        _waiting.remove(id);
      } else {
        _waiting[id] = (
          lotId: waiting.lotId,
          at: waiting.at,
          value: waiting.value,
          refusal: answer.status,
        );
      }
      _changed();
    }
  }

  /// A load that was on its way before has the old answer, so the second one counts.
  Future<bool> _lotHas(String id, Waiting<T> waiting) async {
    final loader = lots.detail(waiting.lotId);
    for (var i = 0; i < 2; i++) {
      await loader.load();
      final lot = loader.value;
      if (loader.failure == null && lot != null && isIn(lot, id, waiting)) {
        if (!_isDisposed) await lots.inStore.load();
        return true;
      }
    }
    return false;
  }

  void _changed() {
    if (_isDisposed) return;
    files.write(_key, {
      for (final MapEntry(key: id, value: waiting) in _waiting.entries)
        id: {
          'lotId': waiting.lotId,
          'at': waiting.at.millisecondsSinceEpoch,
          valueKey: write(waiting.value),
          'refusal': waiting.refusal,
        },
    });
    notifyListeners();
  }

  @override
  void dispose() {
    _isDisposed = true;
    for (final before in [lots, ...after]) {
      before.removeListener(_follow);
    }
    super.dispose();
  }
}
