import 'package:cupping_protocols/cupping_protocols.dart' show Json;

import 'api.dart';
import 'files.dart';
import 'loader.dart';
import 'models.dart';
import 'sheet_saver.dart';
import 'sheet_state.dart';

/// Everything one signed-in person sees, on the server and on this phone.
final class Lab {
  Lab({required this.api, required this.files, required this.member});

  /// Sessions that are loaded ahead, so that they open without internet.
  static const _ahead = 5;

  final Api api;
  final Files files;
  final Member member;
  final Map<String, Loader<SessionDetail>> _details = {};
  final Map<String, SheetSaver> _savers = {};
  bool _isDisposed = false;

  late final sessions = Loader<SessionPage>(
    api: api,
    files: files,
    path: '/v1/sessions?limit=20',
    key: _key('sessions'),
    parse: SessionPage.fromJson,
  );

  String _key(String name) => '${member.id}:cache:$name';
  String _sheetKey(String coffeeId) => '${member.id}:sheet:$coffeeId';

  /// Loads the list, and then the sessions that wait for this person's scores.
  Future<void> refresh() async {
    await sessions.load();
    if (sessions.failure != null) return;
    final open = sessions.value!.items.where((s) => !s.isRevealed && (s.mineLeft ?? 0) > 0);
    for (final session in open.take(_ahead)) {
      if (_isDisposed) return;
      final loader = detail(session.id);
      await loader.load();
      final value = loader.value;
      // Work from an earlier day that never reached the server is sent now.
      if (value != null && !_isDisposed && _hasUnsent(value)) _savers[value.id] ??= _open(value);
    }
  }

  Future<SessionPage?> older(String cursor) async {
    final answer = await api.get(
      '/v1/sessions?limit=20&cursor=${Uri.encodeQueryComponent(cursor)}',
    );
    return answer.ok ? SessionPage.fromJson(answer.data! as Json) : null;
  }

  Loader<SessionDetail> detail(String id) => _details[id] ??= Loader(
    api: api,
    files: files,
    path: '/v1/sessions/${Uri.encodeComponent(id)}',
    key: _key('session:$id'),
    parse: SessionDetail.fromJson,
  );

  Loader<Results> results(String id) => Loader(
    api: api,
    files: files,
    path: '/v1/sessions/${Uri.encodeComponent(id)}/results',
    key: _key('results:$id'),
    parse: Results.fromJson,
  );

  /// The sheets of a session. They keep saving after their screen is closed.
  SheetSaver sheetsOf(SessionDetail session) {
    final known = _savers[session.id];
    if (known != null && !known.isSaved) return known;
    known?.dispose();
    return _savers[session.id] = _open(session);
  }

  SheetSaver _open(SessionDetail session) => SheetSaver(
    start: session.mySheets ?? const [],
    empty: emptySheet(session.protocol),
    save: (coffeeId, body) => api.send(
      'PUT',
      '/v1/sessions/${session.id}/sheets/$coffeeId',
      body: body,
      timeout: const Duration(seconds: 30),
    ),
    store: _Records(files, _sheetKey),
  );

  /// Drops the sheets on this phone and takes the server's version. False without internet.
  Future<bool> reload(String sessionId) async {
    final loader = detail(sessionId);
    await loader.load();
    if (loader.failure != null || loader.value == null) return false;
    _savers.remove(sessionId)
      ?..forget()
      ..dispose();
    return true;
  }

  /// Locks every open sheet. Null when it worked, or else what went wrong.
  Future<String?> lockAll(String sessionId, SheetSaver sheets) async {
    if (!await sheets.settle()) {
      return 'Not everything is saved yet. Check your internet, then try again.';
    }
    for (final coffeeId in sheets.coffeeIds) {
      final entry = sheets[coffeeId];
      if (entry.isLocked) continue;
      final answer = await api.send(
        'POST',
        '/v1/sessions/$sessionId/sheets/$coffeeId/lock',
        body: {'revision': entry.revision},
      );
      final total = answer.ok ? (answer.data! as Json)['total'] : null;
      if (total is! num) {
        return problem(answer.ok ? 0 : answer.status, const {
          409: 'This sheet was changed on another device. Load the newest version.',
          423: 'The scoring is closed.',
        });
      }
      sheets.setLocked(coffeeId, total.toDouble());
    }
    return null;
  }

  Future<String?> reveal(String sessionId) async {
    final answer = await api.send('POST', '/v1/sessions/$sessionId/reveal');
    if (!answer.ok) {
      return problem(answer.status, const {409: 'Nobody has locked a sheet yet.'});
    }
    await detail(sessionId).load();
    return null;
  }

  bool _hasUnsent(SessionDetail session) => session.coffees.any((coffee) {
    final record = files.read(_sheetKey(coffee.id));
    return record != null && record['isSaved'] != true;
  });

  /// True when sheets on this phone have not reached the server.
  bool get hasUnsent => files.names.any(
    (name) => name.startsWith(_sheetKey('')) && files.read(name)?['isSaved'] != true,
  );

  /// The scoring screen that was open, for when Android closes the app in between.
  ({String sessionId, String coffeeId})? get place {
    final saved = files.read(_key('place'));
    if (saved == null) return null;
    final at = DateTime.tryParse('${saved['at']}');
    if (at == null || DateTime.now().difference(at) > const Duration(hours: 6)) return null;
    return (sessionId: '${saved['sessionId']}', coffeeId: '${saved['coffeeId']}');
  }

  void rememberPlace(String sessionId, String coffeeId) => files.write(_key('place'), {
    'sessionId': sessionId,
    'coffeeId': coffeeId,
    'at': DateTime.now().toIso8601String(),
  });
  void forgetPlace() => files.delete(_key('place'));

  void retry() {
    for (final sheets in _savers.values) {
      sheets.retry();
    }
  }

  void forgetEverything() {
    files.names.where((name) => name.startsWith('${member.id}:')).forEach(files.delete);
  }

  void dispose() {
    if (_isDisposed) return;
    _isDisposed = true;
    sessions.dispose();
    for (final loader in _details.values) {
      loader.dispose();
    }
    for (final sheets in _savers.values) {
      sheets.dispose();
    }
  }
}

final class _Records implements SheetStore {
  const _Records(this._files, this._key);

  final Files _files;
  final String Function(String coffeeId) _key;

  @override
  Json? read(String coffeeId) => _files.read(_key(coffeeId));
  @override
  void write(String coffeeId, Json record) => _files.write(_key(coffeeId), record);
  @override
  void delete(String coffeeId) => _files.delete(_key(coffeeId));
}
