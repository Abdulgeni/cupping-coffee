import 'dart:async';
import 'dart:typed_data';

import 'package:cupping_protocols/cupping_protocols.dart' show Json, Protocol;

import 'api.dart';
import 'draft.dart';
import 'files.dart';
import 'decisions.dart';
import 'ecx_sheets.dart';
import 'gradings.dart';
import 'home.dart';
import 'loader.dart';
import 'lot.dart';
import 'lots.dart';
import 'models.dart';
import 'pours.dart';
import 'recipe.dart';
import 'roasts.dart';
import 'sheet_saver.dart';
import 'sheet_state.dart';
import 'steps.dart';
import 'words.dart';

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

  /// What waits for this person. It is made by the server, and kept for when there is none.
  late final home = Loader<Home>(
    api: api,
    files: files,
    path: '/v1/home',
    key: _key('home'),
    parse: Home.fromJson,
  );

  /// The team and the forms are kept on the phone, so a table can be set without internet.
  late final members = Loader<List<Member>>(
    api: api,
    files: files,
    path: '/v1/members?limit=100',
    key: _key('members'),
    parse: (page) => pageItems(page, Member.fromJson),
  );
  late final protocols = Loader<List<Protocol>>(
    api: api,
    files: files,
    path: '/v1/protocols?limit=50',
    key: _key('protocols'),
    parse: (page) => pageItems(page, Protocol.fromJson),
  );
  late final invites = Loader<List<Invite>>(
    api: api,
    files: files,
    path: '/v1/invites?limit=100',
    key: _key('invites'),
    parse: (page) => pageItems(page, Invite.fromJson),
  );

  late final lots = Lots(api: api, files: files, prefix: member.id);

  /// The times of the water that were tapped on this phone.
  late final pours = Pours(api: api, files: files, key: '${member.id}:pours', detail: detail);

  /// What was found in green beans on this phone.
  late final gradings = Gradings(api: api, files: files, prefix: member.id, lots: lots);

  /// The ECX sheets that were filled in on this phone.
  late final ecx = EcxSheets(api: api, files: files, prefix: member.id, lots: lots);

  /// What was decided about lots on this phone. The facts have to be on the server first.
  late final decisions = Decisions(
    api: api,
    files: files,
    prefix: member.id,
    lots: lots,
    after: [gradings, ecx],
  );

  /// How samples were roasted, written down on this phone.
  late final roasts = Roasts(api: api, files: files, prefix: member.id, lots: lots);

  String _key(String name) => '${member.id}:cache:$name';
  String _sheetKey(String coffeeId) => '${member.id}:sheet:$coffeeId';

  /// Loads the list, and then the sessions that wait for this person's scores.
  Future<void> refresh() async {
    if (pours.hasWaiting) unawaited(pours.send());
    if (member.maySetTable && gradings.hasWaiting) unawaited(gradings.send());
    if (member.maySetTable && ecx.hasWaiting) unawaited(ecx.send());
    if (member.isAdmin && decisions.hasWaiting) unawaited(decisions.send());
    if (member.maySetTable && roasts.hasWaiting) unawaited(roasts.send());
    await Future.wait([home.load(), sessions.load(), if (member.maySetTable) lots.load()]);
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

  /// How far a lot is, together with what waits on this phone.
  Progress progressOf(LotSummary item) {
    final id = item.lot.id;
    final decided = decisions
        .waitingFor(id)
        .where((decision) => decisions.refusalOf(decision.id) == null)
        .firstOrNull;
    return Progress(
      isGraded: item.isGreenWithin != null || gradings.hasNewFor(id),
      isRoasted: item.roast != null || roasts.hasNewFor(id),
      isCupped: item.average != null,
      verdict: decided?.verdict ?? item.verdict,
    );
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
    describes: session.describes,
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

  /// The helper put the codes on.
  Future<String?> swapped(String sessionId) async {
    final answer = await api.send('POST', '/v1/sessions/$sessionId/swapped');
    if (!answer.ok) return problem(answer.status);
    await detail(sessionId).load();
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

  static const _tooLate = 'The coffees are revealed, so no score can change any more.';

  /// Adds a guest from outside the lab, with a link of their own. Sending it again after a
  /// lost answer gives the same guest and a new link.
  Future<({String? link, String? problem})> addGuest(
    String sessionId,
    String guestId,
    String name,
  ) => _guestLink(sessionId, '', {'id': guestId, 'name': name});

  /// A new link for a guest who lost theirs. The old one stops working.
  Future<({String? link, String? problem})> renewGuest(String sessionId, String guestId) =>
      _guestLink(sessionId, '/$guestId/link', null);

  Future<({String? link, String? problem})> _guestLink(
    String sessionId,
    String path,
    Json? body,
  ) async {
    final answer = await api.send('POST', '/v1/sessions/$sessionId/guests$path', body: body);
    if (!answer.ok) {
      return (link: null, problem: problem(answer.status, const {423: _tooLate}));
    }
    await detail(sessionId).load();
    return (link: (answer.data! as Json)['link'] as String, problem: null);
  }

  /// Only for a guest who scored nothing yet.
  Future<String?> removeGuest(String sessionId, String guestId) async {
    final answer = await api.send('DELETE', '/v1/sessions/$sessionId/guests/$guestId');
    if (!answer.ok) {
      return problem(answer.status, const {
        409: 'This guest has scored already, so the scores stay. You can leave them out.',
        423: _tooLate,
      });
    }
    await detail(sessionId).load();
    return null;
  }

  /// Keeps the scores of a cupper out of every average, or counts them again with null.
  Future<String?> leaveOut(String sessionId, String cupperId, String? reason) async {
    final path = '/v1/sessions/$sessionId/cuppers/$cupperId/left-out';
    final answer = reason == null
        ? await api.send('DELETE', path)
        : await api.send('POST', path, body: {'reason': reason});
    if (!answer.ok) return problem(answer.status);
    await detail(sessionId).load();
    return null;
  }

  /// Asks the host to open a locked sheet again.
  Future<String?> askCorrection(String sessionId, String coffeeId, String reason) => _correct(
    sessionId,
    'POST',
    'sheets/$coffeeId/correction',
    const {409: 'This sheet is open already.', 423: _tooLate},
    {'reason': reason},
  );

  Future<String?> takeBackCorrection(String sessionId, String coffeeId) =>
      _correct(sessionId, 'DELETE', 'sheets/$coffeeId/correction', const {});

  /// The host opens a sheet that its cupper wants to change.
  Future<String?> openSheet(String sessionId, String correctionId) => _correct(
    sessionId,
    'POST',
    'corrections/$correctionId/open',
    const {404: 'This request was taken back.', 423: _tooLate},
  );

  Future<String?> _correct(
    String sessionId,
    String method,
    String path,
    Map<int, String> known, [
    Json? body,
  ]) async {
    final answer = await api.send(method, '/v1/sessions/$sessionId/$path', body: body);
    if (answer.status != 0) await detail(sessionId).load();
    return answer.ok ? null : problem(answer.status, known);
  }

  bool get hasDraft => files.read(_key('draft')) != null;
  SessionDraft openDraft() => SessionDraft(
    name: '${dayOf(DateTime.now())} table',
    keep: (draft) => files.write(_key('draft'), draft),
    saved: files.read(_key('draft')),
    recipe: _lastRecipe,
  );

  /// A lab uses the same bowls every day, so the next table starts with the last recipe.
  Recipe get _lastRecipe {
    try {
      return Recipe.fromJson(files.read(_key('recipe'))!);
    } on TypeError {
      return Recipe.standard;
    }
  }

  void forgetDraft() => files.delete(_key('draft'));

  /// Sets the table. The id of the new session, or what went wrong.
  Future<({String? id, String? problem})> setTable(SessionDraft draft) async {
    if (draft.missing case final missing?) return (id: null, problem: missing);
    final forms = protocols.value;
    if (forms == null || forms.isEmpty) return (id: null, problem: problem(0));
    final chosen = draft.coffees.map((coffee) => coffee.lotId).nonNulls;
    if (chosen.any(lots.isWaiting)) await lots.send();
    if (chosen.any(lots.isWaiting)) {
      const problem =
          'A new lot on this table has not reached the server yet. Try again in a moment.';
      return (id: null, problem: problem);
    }
    if (roasts.isSending(chosen)) await roasts.send();
    if (roasts.isSending(chosen)) {
      const problem = 'A new roast has not reached the server yet. Try again in a moment.';
      return (id: null, problem: problem);
    }
    // One that the server refused is not on the table.
    final form = forms.where((form) => form.id == draft.protocolId).firstOrNull ?? forms.first;
    final body = draft.toRequest(form, (lotId) {
      final newest = roasts.newestFor(lotId);
      return newest == null || roasts.isWaiting(lotId, newest.id) ? null : newest.id;
    });
    final answer = await api.send('POST', '/v1/sessions', body: body);
    if (!answer.ok) {
      const known = {
        0: 'No answer from the server. Your table is kept on this phone. Try again in a moment.',
        400: 'The team has changed. Choose the cuppers again.',
        403: 'Only judges and admins can set a table.',
      };
      return (id: null, problem: problem(answer.status, known));
    }
    files.write(_key('recipe'), draft.recipe.recipe.toJson());
    forgetDraft();
    return (id: (answer.data! as Json)['id'] as String, problem: null);
  }

  Future<String?> deleteSession(String sessionId) async {
    final answer = await api.send('DELETE', '/v1/sessions/$sessionId');
    if (answer.ok || answer.status == 404) return null;
    return problem(answer.status, const {
      409: 'Somebody has locked a sheet, so this session has to stay.',
    });
  }

  /// Makes an invite. Its link is shown only this once.
  Future<({Invite? invite, String? link, String? problem})> invite(
    String email,
    String role,
  ) async {
    final answer = await api.send(
      'POST',
      '/v1/invites',
      body: {'email': email.trim(), 'role': role},
    );
    if (answer.data case final Json data when answer.ok) {
      await invites.load();
      return (
        invite: Invite.fromJson(data),
        link: '${api.base}/invite#${data['token']}',
        problem: null,
      );
    }
    const known = {400: 'Check the email address.', 409: 'This person is already in the team.'};
    return (invite: null, link: null, problem: problem(answer.status, known));
  }

  Future<String?> cancelInvite(String id) async {
    final answer = await api.send('DELETE', '/v1/invites/$id');
    if (!answer.ok && answer.status != 404) return problem(answer.status);
    await invites.load();
    return null;
  }

  static const _teamProblems = {
    403: 'Only an admin can do this, and you are not one any more.',
    404: 'This person is not in the team any more.',
  };

  Future<String?> changeRole(String memberId, String role) async {
    final answer = await api.send('PATCH', '/v1/members/$memberId', body: {'role': role});
    if (!answer.ok) return problem(answer.status, _teamProblems);
    await members.load();
    return null;
  }

  Future<String?> removeMember(String memberId) async {
    final answer = await api.send('DELETE', '/v1/members/$memberId');
    if (!answer.ok && answer.status != 404) return problem(answer.status, _teamProblems);
    await members.load();
    return null;
  }

  /// A link that lets somebody choose a new password. It is shown only this once.
  Future<({String? link, String? problem})> passwordLink(String memberId) async {
    final answer = await api.send('POST', '/v1/members/$memberId/password-link');
    if (answer.data case final Json data when answer.ok) {
      return (link: '${api.base}/new-password#${data['token']}', problem: null);
    }
    return (link: null, problem: problem(answer.status, _teamProblems));
  }

  /// The report for a buyer, drawn by the server.
  Future<({Uint8List? pdf, String? problem})> report(String sessionId, String coffeeId) => _pdf(
    '/v1/sessions/$sessionId/coffees/$coffeeId/report',
    'There is no report for this coffee.',
  );

  static String _share(String sessionId, String coffeeId) =>
      '/v1/sessions/$sessionId/coffees/$coffeeId/share';

  /// The link for a buyer of one coffee, as far as the server tells it. Never the link itself.
  Future<({ShareState? share, String? problem})> shareState(
    String sessionId,
    String coffeeId,
  ) async {
    final answer = await api.get(_share(sessionId, coffeeId));
    if (answer.data case final Json data when answer.ok) {
      return (share: ShareState.fromJson(data), problem: null);
    }
    return (share: null, problem: problem(answer.status));
  }

  /// A new link. It is shown only this once, and the old one stops working.
  Future<({String? link, String? problem})> makeShare(String sessionId, String coffeeId) async {
    final answer = await api.send('POST', _share(sessionId, coffeeId));
    if (answer.data case final Json data when answer.ok) {
      return (link: data['link'] as String, problem: null);
    }
    return (link: null, problem: problem(answer.status));
  }

  Future<String?> removeShare(String sessionId, String coffeeId) async {
    final answer = await api.send('DELETE', _share(sessionId, coffeeId));
    return answer.ok ? null : problem(answer.status);
  }

  /// The codes to print and put beside the bowls.
  Future<({Uint8List? pdf, String? problem})> cards(String sessionId) =>
      _pdf('/v1/sessions/$sessionId/cards', 'There are no cards for this table.');

  /// One page of labels for the sample bags.
  Future<({Uint8List? pdf, String? problem})> labels(String lotId) =>
      _pdf('/v1/lots/$lotId/labels', 'There are no labels for this lot.');

  Future<({Uint8List? pdf, String? problem})> _pdf(String path, String none) async {
    final answer = await api.pdf(path);
    if (answer.data case final Uint8List pdf when answer.ok) return (pdf: pdf, problem: null);
    return (pdf: null, problem: problem(answer.status, {404: none, 409: none}));
  }

  bool _hasUnsent(SessionDetail session) => session.coffees.any((coffee) {
    final record = files.read(_sheetKey(coffee.id));
    return record != null && record['isSaved'] != true;
  });

  /// True when sheets, lots or taps on this phone have not reached the server.
  bool get hasUnsent =>
      lots.hasWaiting ||
      gradings.hasWaiting ||
      ecx.hasWaiting ||
      decisions.hasWaiting ||
      roasts.hasWaiting ||
      pours.hasWaiting ||
      files.names.any(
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
    if (lots.hasWaiting) lots.send();
    if (gradings.hasWaiting) gradings.send();
    if (ecx.hasWaiting) ecx.send();
    if (decisions.hasWaiting) decisions.send();
    if (roasts.hasWaiting) roasts.send();
    if (pours.hasWaiting) pours.send();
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
    decisions.dispose();
    gradings.dispose();
    ecx.dispose();
    roasts.dispose();
    lots.dispose();
    pours.dispose();
    for (final loader in [home, sessions, members, protocols, invites]) {
      loader.dispose();
    }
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
