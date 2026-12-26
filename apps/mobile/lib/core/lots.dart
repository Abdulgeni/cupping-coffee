import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter/foundation.dart';

import 'api.dart';
import 'files.dart';
import 'loader.dart';
import 'lot.dart';
import 'new_id.dart';

const _problems = {
  403: 'Only judges and admins can change lots.',
  404: 'This lot does not exist any more.',
};

/// A lot that was written on this phone and has not reached the server.
final class _Waiting {
  const _Waiting(this.fields, {this.wasSent = false, this.refusal});

  _Waiting.fromJson(Json json)
    : fields = json['fields'] as Json,
      wasSent = json['wasSent'] as bool,
      refusal = json['refusal'] as int?;

  final Json fields;

  /// It was sent once, so the server may have it, perhaps with older words.
  final bool wasSent;

  /// Why the server does not want it. Sending it again would not help.
  final int? refusal;

  Json toJson() => {'fields': fields, 'wasSent': wasSent, 'refusal': refusal};
}

/// The coffee lots. New ones are kept on the phone until the server has them, because a
/// washing station often has no internet.
final class Lots extends ChangeNotifier {
  Lots({required this._api, required this._files, required this._prefix}) {
    for (final name in _files.names.where((name) => name.startsWith(_waitingKey('')))) {
      try {
        _waiting[name.substring(_waitingKey('').length)] = _Waiting.fromJson(_files.read(name)!);
      } on TypeError {
        _files.delete(name);
      }
    }
  }

  final Api _api;
  final Files _files;
  final String _prefix;
  final Map<String, _Waiting> _waiting = {};
  final Map<String, Loader<LotDetail>> _details = {};
  bool _isDisposed = false;
  Future<void>? _busy;

  late final inStore = _list('no');
  late final putAway = _list('yes');

  Loader<LotPage> _list(String away) => Loader(
    api: _api,
    files: _files,
    path: '/v1/lots?limit=100&away=$away',
    key: '$_prefix:cache:lots:$away',
    parse: LotPage.fromJson,
  );

  String _waitingKey(String id) => '$_prefix:lot:$id';
  String _draftKey(String? id) => '$_prefix:lot-draft:${id ?? 'new'}';

  /// A screen may start this while it is being built, when no other screen can change yet.
  Future<void> get _later => Future<void>.value();

  bool get hasWaiting => _waiting.isNotEmpty;
  bool isWaiting(String id) => _waiting.containsKey(id);

  /// Why the server refused a lot from this phone, in words.
  String? refusalOf(String id) => switch (_waiting[id]?.refusal) {
    null => null,
    final status => problem(status, _problems),
  };

  /// The lots in the store. The ones that wait on this phone come first.
  List<LotSummary> get all => [
    for (final MapEntry(key: id, value: lot) in _waiting.entries)
      LotSummary.fresh(Lot.fromJson({...lot.fields, 'id': id, 'isAway': false})),
    for (final item in inStore.value?.items ?? const <LotSummary>[])
      if (!isWaiting(item.lot.id)) item,
  ];

  /// What this phone knows about one lot without asking the server.
  Lot? find(String id) =>
      [...all, ...?putAway.value?.items].where((item) => item.lot.id == id).firstOrNull?.lot;

  Loader<LotDetail> detail(String id) => _details[id] ??= Loader(
    api: _api,
    files: _files,
    path: '/v1/lots/${Uri.encodeComponent(id)}',
    key: '$_prefix:cache:lot:$id',
    parse: LotDetail.fromJson,
  );

  /// Sends what waits, and brings the list up to date.
  Future<void> load() async {
    await _later;
    if (hasWaiting) await send();
    await inStore.load();
  }

  /// Keeps a new lot on the phone and sends it. It is safe as soon as this returns.
  String add(Json fields) {
    final id = newId();
    _keep(id, _Waiting(fields));
    send();
    return id;
  }

  /// Null when it worked, or else what went wrong.
  Future<String?> change(String id, Json fields) async {
    if (_waiting[id] case final lot?) {
      _keep(id, _Waiting(fields, wasSent: lot.wasSent));
      send();
      return null;
    }
    return _tell('PUT', id, fields);
  }

  Future<String?> move(String id, {required bool isAway}) => _tell('PATCH', id, {'isAway': isAway});

  Future<String?> _tell(String method, String id, Json body) async {
    final answer = await _api.send(method, '/v1/lots/$id', body: body);
    if (!answer.ok) return problem(answer.status, _problems);
    await Future.wait([detail(id).load(), inStore.load(), putAway.load()]);
    return null;
  }

  /// Throws away a lot that the server does not want.
  void discard(String id) {
    _waiting.remove(id);
    _files.delete(_waitingKey(id));
    _changed();
  }

  Future<void> send() => _busy ??= _send().whenComplete(() => _busy = null);

  Future<void> _send() async {
    await _later;
    // Lots that were added or changed while others were on their way go in the next round.
    while (!_isDisposed && _waiting.values.any((lot) => lot.refusal == null)) {
      final sent = <String, Json>{};
      for (final id in [..._waiting.keys]) {
        final lot = _waiting[id];
        if (lot == null || lot.refusal != null) continue;
        _keep(id, _Waiting(lot.fields, wasSent: true));
        var answer = await _api.send('POST', '/v1/lots', body: {'id': id, 'lot': lot.fields});
        // The server keeps the first version it got, so newer words have to follow.
        if (answer.ok && lot.wasSent) {
          answer = await _api.send('PUT', '/v1/lots/$id', body: lot.fields);
        }
        if (_isDisposed) return;
        if (answer.ok) {
          sent[id] = lot.fields;
        } else if (const {400, 403, 409, 422}.contains(answer.status)) {
          _keep(id, _Waiting(lot.fields, wasSent: true, refusal: answer.status));
        } else {
          break;
        }
      }
      if (sent.isEmpty) return;
      // Until the list has them they stay here, or they would vanish from the screen.
      await inStore.load();
      if (_isDisposed || inStore.failure != null) return;
      sent.forEach((id, fields) {
        if (identical(_waiting[id]?.fields, fields)) discard(id);
      });
    }
  }

  /// A form that was not saved yet, for when Android closes the app in between.
  LotDraft? draftOf(String? id) {
    final saved = _files.read(_draftKey(id));
    if (saved == null) return null;
    try {
      return LotDraft(saved.cast<String, String>().map(MapEntry.new));
    } on TypeError {
      return null;
    }
  }

  void keepDraft(String? id, LotDraft draft) => _files.write(_draftKey(id), draft.texts);
  void forgetDraft(String? id) => _files.delete(_draftKey(id));

  void _keep(String id, _Waiting lot) {
    _waiting[id] = lot;
    _files.write(_waitingKey(id), lot.toJson());
    _changed();
  }

  void _changed() {
    if (!_isDisposed) notifyListeners();
  }

  @override
  void dispose() {
    _isDisposed = true;
    for (final loader in [inStore, putAway, ..._details.values]) {
      loader.dispose();
    }
    super.dispose();
  }
}
