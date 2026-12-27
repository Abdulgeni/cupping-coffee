import 'dart:async';
import 'dart:convert';

import 'package:cupping_protocols/cupping_protocols.dart';
import 'package:flutter/foundation.dart';

import 'api.dart';
import 'description.dart';
import 'models.dart';

enum SaveStatus {
  saved,
  saving,

  /// No answer from the server. It tries again by itself.
  waiting,
  signedOut,

  /// Another device saved a different version.
  stale,

  /// The sheet is locked or the coffees are revealed.
  closed,
  refused;

  bool get isDead => this == stale || this == closed || this == refused;
}

/// The description is null at a table where the coffees are not described.
typedef Content = ({Sheet sheet, List<String> notes, Description? description});

final class Entry {
  const Entry(this.content, this.revision, this.total, this.status);

  final Content content;
  final int revision;
  final double? total;
  final SaveStatus status;

  bool get isLocked => total != null;
}

/// Keeps one record for each coffee on the phone.
abstract interface class SheetStore {
  Json? read(String coffeeId);
  void write(String coffeeId, Json record);
  void delete(String coffeeId);
}

Json _contentToJson(Content content) => {
  'sheet': content.sheet.toJson(),
  'notes': content.notes,
  'description': ?content.description?.toJson(),
};
Content _contentFromJson(Json json) => (
  sheet: Sheet.fromJson(json['sheet'] as Json),
  notes: (json['notes'] as List<dynamic>).cast<String>(),
  description: json['description'] == null
      ? null
      : Description.fromJson(json['description'] as Json),
);

bool _isSame(Content a, Content b) {
  List<Object?> sorted(Map<String, num> values) => [
    for (final id in values.keys.toList()..sort()) [id, values[id]],
  ];
  String flat(Content c) => jsonEncode([
    c.sheet.protocolId,
    c.sheet.protocolVersion,
    sorted(c.sheet.ratings),
    [for (final cup in c.sheet.cups) cup.toJson()],
    c.sheet.defectType,
    c.notes,
    sorted(c.description?.strengths ?? const {}),
    c.description?.tastes ?? const <String>[],
    c.description?.feels ?? const <String>[],
  ]);
  return flat(a) == flat(b);
}

final class _Slot {
  _Slot(this.entry);

  Entry entry;

  /// What the server may already have. It is sent again unchanged after a lost answer.
  Content? sending;
  Timer? timer;
  Future<void>? busy;
}

/// Saves every change by itself, one request at a time for each coffee.
final class SheetSaver extends ChangeNotifier {
  SheetSaver({
    required List<MySheet> start,
    required Sheet empty,
    required this._save,
    required this._store,
    bool describes = false,
    this.delay = const Duration(milliseconds: 500),
    this.retryDelay = const Duration(seconds: 4),
  }) {
    for (final mine in start) {
      final slot = _Slot(
        Entry(
          (
            sheet: mine.sheet ?? empty,
            notes: mine.notes,
            description: describes ? mine.description ?? const Description() : null,
          ),
          mine.revision,
          mine.total,
          SaveStatus.saved,
        ),
      );
      _slots[mine.coffeeId] = slot;
      _restore(mine.coffeeId, slot);
      if (slot.entry.status == SaveStatus.saving) _plan(mine.coffeeId, Duration.zero);
    }
  }

  final Future<Answer> Function(String coffeeId, Json body) _save;
  final SheetStore _store;
  final Duration delay;
  final Duration retryDelay;
  final Map<String, _Slot> _slots = {};
  bool _isDisposed = false;

  Iterable<String> get coffeeIds => _slots.keys;
  Entry operator [](String coffeeId) => _slots[coffeeId]!.entry;
  bool get isSaved => _slots.values.every((s) => s.entry.status == SaveStatus.saved);

  void change(String coffeeId, Content content) {
    final slot = _slots[coffeeId];
    if (slot == null || slot.entry.isLocked || slot.entry.status.isDead) return;
    _update(coffeeId, slot, content: content, status: SaveStatus.saving);
    _plan(coffeeId, delay);
  }

  void setLocked(String coffeeId, double total) {
    final slot = _slots[coffeeId];
    if (slot != null) _update(coffeeId, slot, total: total, status: SaveStatus.saved);
  }

  /// Sends everything that waits now, for example when the app is opened again.
  void retry() {
    for (final MapEntry(:key, :value) in _slots.entries) {
      final status = value.entry.status;
      if (status != SaveStatus.saved && !status.isDead) _plan(key, Duration.zero);
    }
  }

  /// Finishes all saves. True when the server has everything.
  Future<bool> settle() async {
    await Future.wait([for (final id in _slots.keys) _flush(id)]);
    return isSaved;
  }

  /// Forgets the work on this phone, so that the server's version can be loaded.
  void forget() => _slots.keys.forEach(_store.delete);

  @override
  void dispose() {
    _isDisposed = true;
    for (final slot in _slots.values) {
      slot.timer?.cancel();
    }
    super.dispose();
  }

  /// Brings back work from this phone. The session can come from the phone too, so
  /// either of the two can be the newer one.
  void _restore(String coffeeId, _Slot slot) {
    final record = _store.read(coffeeId);
    if (record == null) return;
    final Content content;
    final Content? sending;
    final int revision;
    try {
      content = _contentFromJson(record);
      sending = record['sending'] == null ? null : _contentFromJson(record['sending'] as Json);
      revision = record['revision'] as int;
    } on TypeError {
      return _store.delete(coffeeId);
    }
    final server = slot.entry;
    if (revision > server.revision) {
      slot.entry = Entry(
        content,
        revision,
        (record['total'] as num?)?.toDouble() ?? server.total,
        record['isSaved'] == true ? SaveStatus.saved : SaveStatus.saving,
      );
      slot.sending = sending;
      return;
    }
    if (server.isLocked) return _store.delete(coffeeId);
    if (record['total'] case final num total when revision == server.revision) {
      slot.entry = Entry(content, revision, total.toDouble(), SaveStatus.saved);
      return;
    }
    // Either the server never got the last save, or it did and only its answer was lost.
    final hasArrived =
        sending != null && server.revision == revision + 1 && _isSame(server.content, sending);
    if (revision != server.revision && !hasArrived) return _store.delete(coffeeId);
    if (_isSame(server.content, content)) return;
    slot.entry = Entry(content, server.revision, null, SaveStatus.saving);
  }

  void _plan(String coffeeId, Duration wait) {
    if (_isDisposed) return;
    final slot = _slots[coffeeId]!;
    slot.timer?.cancel();
    slot.timer = Timer(wait, () => _flush(coffeeId));
  }

  Future<void> _flush(String coffeeId) {
    final slot = _slots[coffeeId]!;
    slot.timer?.cancel();
    return slot.busy ??= _push(coffeeId, slot).whenComplete(() => slot.busy = null);
  }

  Future<void> _push(String coffeeId, _Slot slot) async {
    while (!_isDisposed && slot.entry.status != SaveStatus.saved && !slot.entry.status.isDead) {
      final sent = slot.sending ??= slot.entry.content;
      _keep(coffeeId, slot);
      final answer = await _save(coffeeId, {
        ..._contentToJson(sent),
        'revision': slot.entry.revision,
      });
      if (_isDisposed) return;
      final data = answer.data;
      final revision = answer.ok && data is Json ? data['revision'] : null;
      if (revision is! int) {
        final status = _failures[answer.status] ?? SaveStatus.waiting;
        _update(coffeeId, slot, status: status);
        if (!status.isDead) _plan(coffeeId, retryDelay);
        return;
      }
      slot.sending = null;
      _update(
        coffeeId,
        slot,
        revision: revision,
        status: _isSame(sent, slot.entry.content) ? SaveStatus.saved : SaveStatus.saving,
      );
    }
  }

  static const _failures = {
    400: SaveStatus.refused,
    401: SaveStatus.signedOut,
    404: SaveStatus.closed,
    409: SaveStatus.stale,
    422: SaveStatus.refused,
    423: SaveStatus.closed,
  };

  void _update(
    String coffeeId,
    _Slot slot, {
    Content? content,
    int? revision,
    double? total,
    required SaveStatus status,
  }) {
    final old = slot.entry;
    slot.entry = Entry(
      content ?? old.content,
      revision ?? old.revision,
      total ?? old.total,
      status,
    );
    _keep(coffeeId, slot);
    notifyListeners();
  }

  void _keep(String coffeeId, _Slot slot) {
    final entry = slot.entry;
    _store.write(coffeeId, {
      ..._contentToJson(entry.content),
      'revision': entry.revision,
      'total': entry.total,
      'isSaved': entry.status == SaveStatus.saved,
      'sending': slot.sending == null ? null : _contentToJson(slot.sending!),
    });
  }
}
