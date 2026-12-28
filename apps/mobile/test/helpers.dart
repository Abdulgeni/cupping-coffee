import 'dart:convert';
import 'dart:io';

import 'package:addis_cupping/core/account.dart';
import 'package:addis_cupping/core/api.dart';
import 'package:addis_cupping/core/files.dart';
import 'package:addis_cupping/core/sharing.dart';
import 'package:clock/clock.dart';
import 'package:cupping_protocols/cupping_protocols.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

dynamic readJson(String path) => jsonDecode(File(path).readAsStringSync());

const _forms = '../../packages/protocols/src/data';
final cva = readJson('$_forms/cva-affective.v1.json') as Json;
final sca = readJson('$_forms/sca-2004.v1.json') as Json;
/// A form that a lab made, as the server sends it.
final house = (readJson('../../packages/contracts/test/forms.json') as Json)['protocol'] as Json;
final flavors = Flavors.fromJson(readJson('assets/flavors.json') as List<dynamic>);

/// Keeps the login in memory, like the phone keeps it in its vault.
final class MemoryVault implements Vault {
  String? login;

  @override
  Future<String?> read() async => login;
  @override
  Future<void> write(String? value) async => login = value;
}

/// Remembers what was shared.
final class FakeSharing implements Sharing {
  final List<String> shared = [];

  @override
  Future<void> text(String text) async => shared.add(text);
  @override
  Future<void> pdf(List<int> file, String name) async => shared.add('$name ${utf8.decode(file)}');
}

/// A small copy of the real server, with one session that Hanna cups.
final class FakeServer {
  FakeServer({Json? protocol, this.isHost = false, this.role = 'cupper'})
    : protocol = protocol ?? cva;

  /// Other names for the session and the first lot, as they stand in printed codes.
  static const sessionUuid = '11111111-1111-4111-8111-111111111111';
  static const lotUuid = '22222222-2222-4222-8222-222222222222';
  static const cookie = '__Secure-addis.session_token=abc.def';
  final Json protocol;
  final bool isHost;
  final String role;

  bool isOnline = true;

  /// False after an admin removed the person, or the login got too old.
  bool isLoginGood = true;
  bool isRevealed = false;

  /// Guests of the one session, by id. A guest who locked a sheet cannot be taken off.
  final Map<String, String> guests = {};
  int links = 0;

  /// Coffees that have a link for a buyer.
  final Set<String> shared = {};

  /// Who the host left out, and why.
  final Map<String, String> leftOut = {};

  /// The server saves, but the phone never hears about it.
  bool losesAnswers = false;
  bool isDeleted = false;

  /// Tables that were set from the app, by id.
  final Map<String, Json> made = {};
  final List<Json> invites = [];

  /// Null after Selam was removed from the team.
  String? selamsRole = 'cupper';
  final List<String> calls = [];

  /// The roasts of samples, by lot, and the newest first.
  final Map<String, List<Json>> roasts = {};
  int? roastRefusal;

  /// The roast of the first coffee on the table.
  Json? roastOnTable;

  http.Response _roast(String lotId, String id, Json body) {
    if (roastRefusal case final status?) return _json({}, status);
    final all = roasts[lotId] ??= [];
    final at = clock.now().subtract(Duration(milliseconds: body['ago'] as int));
    all
      ..removeWhere((roast) => roast['id'] == id)
      ..add({
        'id': id,
        'roastedAt': at.toUtc().toIso8601String(),
        'roastedBy': 'Hanna',
        'roast': body['roast'],
      })
      ..sort((a, b) => '${b['roastedAt']}'.compareTo('${a['roastedAt']}'));
    return http.Response('', 204);
  }

  /// Whether the cuppers also say how strong each part is, and what they found.
  bool describes = false;
  Json? described;

  /// The decisions, by lot, and the newest first.
  final Map<String, List<Json>> decisions = {};

  /// The copy that the server keeps with a decision.
  Json decisionFacts = {'score': null, 'ecx': null, 'green': null};

  /// Like the server: a decision on older facts is refused.
  http.Response _decide(String lotId, Json body) {
    if (role != 'admin') return _json({}, 403);
    final at = clock.now().subtract(Duration(milliseconds: body['ago'] as int));
    final basis = body['basis'] as Json;
    String? known(List<Json>? all, String fact) =>
        all
                ?.where(
                  (one) =>
                      one['id'] == basis[fact] ||
                      !DateTime.parse(one['gradedAt'] as String).isAfter(at),
                )
                .firstOrNull?['id']
            as String?;
    final now = {
      'score': lotId == 'a1b2c3' ? _cupping['coffeeId'] : null,
      'ecx': known(ecx[lotId], 'ecx'),
      'green': known(gradings[lotId], 'green'),
    };
    if (now.entries.any((fact) => basis[fact.key] != fact.value)) return _json({}, 409);
    (decisions[lotId] ??= []).insert(0, {
      'id': body['id'],
      'decidedAt': at.toUtc().toIso8601String(),
      'decidedBy': 'Hanna',
      'verdict': body['verdict'],
      'reason': body['reason'],
      'basis': basis,
      'facts': decisionFacts,
    });
    return _json({'id': body['id']}, 201);
  }

  /// The ECX sheets, by lot, and the newest first.
  final Map<String, List<Json>> ecx = {};
  int? ecxRefusal;

  http.Response _ecx(String lotId, Json body) {
    if (ecxRefusal case final status?) return _json({}, status);
    final all = ecx[lotId] ??= [];
    final at = clock.now().subtract(Duration(milliseconds: body['ago'] as int));
    if (!all.any((sheet) => sheet['id'] == body['id'])) {
      all.insert(0, {
        'id': body['id'],
        'gradedAt': at.toUtc().toIso8601String(),
        'gradedBy': 'Hanna',
        'sheet': body['sheet'],
      });
    }
    return _json({'id': body['id']}, 201);
  }

  /// The gradings of green beans, by lot, and the newest first.
  final Map<String, List<Json>> gradings = {};
  int? gradingRefusal;

  http.Response _grade(String lotId, Json body) {
    if (gradingRefusal case final status?) return _json({}, status);
    final all = gradings[lotId] ??= [];
    if (!all.any((grading) => grading['id'] == body['id'])) {
      final at = clock.now().subtract(Duration(milliseconds: body['ago'] as int));
      all.insert(0, {
        'id': body['id'],
        'gradedAt': at.toUtc().toIso8601String(),
        'gradedBy': 'Hanna',
        'green': body['green'],
      });
    }
    return _json({'id': body['id']}, 201);
  }

  /// The lots, by id. The first one was cupped once.
  final Map<String, Json> lots = {
    'a1b2c3': {..._kochere, 'isAway': false},
  };
  static const Json _kochere = {
    'name': 'Kochere Hafursa',
    'region': 'Yirgacheffe',
    'place': 'Kochere, Hafursa',
    'station': 'Hafursa washing station',
    'process': 'washed',
    'variety': '',
    'altitudeFrom': 1950,
    'altitudeTo': 2200,
    'harvest': 2026,
    'grade': '1',
    'bags': 120,
    'bagKg': 60,
    'moisture': 10.8,
    'reference': 'AE-0126',
    'remarks': '',
  };

  /// What the server says to every new lot. Null to accept them.
  int? lotRefusal;
  final Map<String, Json> sheets = {
    for (final id in ['c1', 'c2'])
      id: {'coffeeId': id, 'sheet': null, 'notes': <String>[], 'revision': 0, 'total': null},
  };

  /// How the bowls are made. Null for a session from before the recipes.
  Json? recipe = {'milliliters': 150, 'grams': 8.25, 'celsius': 93, 'breakAfter': 4};

  /// When the water went in, by coffee.
  final Map<String, DateTime> poured = {};

  http.Response _pour(String method, String id, Json body) {
    if (isRevealed) return _json({}, 423);
    if (method == 'DELETE') {
      poured.remove(id);
      return http.Response('', 204);
    }
    final time = poured[id] ??= clock.now().subtract(Duration(milliseconds: body['ago'] as int));
    return _json({'pouredAt': time.toUtc().toIso8601String()});
  }

  late final client = MockClient(_answer);

  Future<http.Response> _answer(http.Request request) async {
    final path = request.url.path
        .replaceFirst('/api', '')
        .replaceFirst(sessionUuid, 's1')
        .replaceFirst(lotUuid, 'a1b2c3');
    calls.add('${request.method} $path');
    if (!isOnline) throw const SocketException('No internet');
    final body = request.body.isEmpty
        ? const <String, dynamic>{}
        : jsonDecode(request.body) as Json;
    final answer = _route(request, path, body);
    final isLost = losesAnswers && request.method != 'GET' && path.startsWith('/v1');
    if (isLost) throw const SocketException('Cut off');
    return answer;
  }

  http.Response _json(Object? value, [int status = 200, Map<String, String> headers = const {}]) =>
      http.Response.bytes(
        utf8.encode(jsonEncode(value)),
        status,
        headers: {'content-type': 'application/json', ...headers},
      );

  http.Response _route(http.Request request, String path, Json body) {
    if (path == '/v1/login-options') return _json({'google': true, 'googleClientId': 'web-id'});
    if (path.startsWith('/auth/sign-in')) {
      final idToken = (body['idToken'] as Json?)?['token'];
      final isGood = body['password'] == 'right password' || idToken == 'google says hanna';
      if (!isGood) return _json({'code': 'INVALID'}, 401);
      isLoginGood = true;
      return _json({}, 200, {'set-cookie': '$cookie; Path=/; HttpOnly; Secure'});
    }
    if (request.headers['cookie'] != cookie || !isLoginGood) return _json({}, 401);
    final parts = path.split('/').skip(1).toList();
    return switch (parts) {
      ['v1', 'me'] => _json({
        'id': 'hanna',
        'name': 'Hanna',
        'email': 'hanna@lab.et',
        'role': role,
      }),
      ['v1', 'home'] => _json(home),
      ['v1', 'members'] => _page([
        {'id': 'hanna', 'name': 'Hanna', 'email': 'hanna@lab.et', 'role': role},
        if (selamsRole case final selamsRole?)
          {'id': 'selam', 'name': 'Selam', 'email': 'selam@lab.et', 'role': selamsRole},
      ]),
      ['v1', 'members', 'selam', ...] when selamsRole == null => _json({}, 404),
      ['v1', 'members', 'selam', 'password-link'] => _json({
        'token': 'new-password-token',
        'expiresAt': '2026-12-27T06:00:00.000Z',
      }, 201),
      ['v1', 'members', 'selam'] => _changeSelam(request.method, body),
      ['v1', 'protocols'] => _page([cva, sca]),
      ['v1', 'invites'] when request.method == 'POST' => _invite(body),
      ['v1', 'invites'] => _page(invites),
      ['v1', 'invites', final id] => _cancel(id),
      ['v1', 'lots', ...] when role == 'cupper' => _json({}, 403),
      ['v1', 'sessions', 's1', 'cards'] || ['v1', 'lots', 'a1b2c3', 'labels'] => http.Response(
        '%PDF',
        200,
        headers: {'content-type': 'application/pdf'},
      ),
      ['v1', 'lots'] when request.method == 'POST' => _makeLot(body),
      ['v1', 'lots'] => _page([
        for (final MapEntry(key: id, value: lot) in lots.entries)
          if (lot['isAway'] == (request.url.queryParameters['away'] == 'yes'))
            {
              ...lot,
              'id': id,
              'cuppings': id == 'a1b2c3' ? 1 : 0,
              'latest': id == 'a1b2c3' ? _cupping : null,
              'green': gradings[id] == null ? null : {'isWithin': false},
              'verdict': decisions[id]?.first['verdict'],
              'roast': roasts[id]?.first,
            },
      ]),
      ['v1', 'lots', final id, ...] when !lots.containsKey(id) => _json({}, 404),
      ['v1', 'lots', final id, 'gradings'] => _grade(id, body),
      ['v1', 'lots', final id, 'ecx'] => _ecx(id, body),
      ['v1', 'lots', final id, 'decisions'] => _decide(id, body),
      ['v1', 'lots', final id, 'roasts', final roastId] => _roast(id, roastId, body),
      ['v1', 'lots', final id] when request.method == 'GET' => _json({
        ...lots[id]!,
        'id': id,
        'cuppings': [if (id == 'a1b2c3') _cupping],
        'gradings': gradings[id] ?? const <Json>[],
        'decisions': decisions[id] ?? const <Json>[],
        'ecx': ecx[id] ?? const <Json>[],
        'roasts': roasts[id] ?? const <Json>[],
      }),
      ['v1', 'lots', final id] => _changeLot(id, body),
      ['v1', 'sessions', 's1', 'coffees', final id, 'pour'] => _pour(request.method, id, body),
      ['v1', 'sessions'] when request.method == 'POST' => _make(body),
      ['v1', 'sessions'] => _page([if (!isDeleted) _summary]),
      ['v1', 'sessions', 's1'] when request.method == 'DELETE' => _delete(),
      ['v1', 'sessions', 's1', 'coffees', 'c1', 'report'] => http.Response(
        '%PDF',
        200,
        headers: {'content-type': 'application/pdf'},
      ),
      ['v1', 'sessions', 's1', 'coffees', final id, 'share'] => _sharing(request.method, id),
      ['v1', 'sessions', 's1'] => _json(detail),
      ['v1', 'sessions', 's1', 'results'] => _json(results),
      ['v1', 'sessions', 's1', 'swapped'] => _swap(),
      ['v1', 'sessions', 's1', 'guests'] => _guest(body['id'] as String, body['name'] as String),
      ['v1', 'sessions', 's1', 'guests', final id, 'link'] => _guest(id, guests[id]!),
      ['v1', 'sessions', 's1', 'guests', final id] => _takeOff(id),
      ['v1', 'sessions', 's1', 'cuppers', final id, 'left-out'] => _leaveOut(
        id,
        request.method == 'POST' ? body['reason'] as String : null,
      ),
      ['v1', 'sessions', 's1', 'reveal'] => _reveal(),
      ['v1', 'sessions', 's1', 'sheets', final id] => _save(id, body),
      ['v1', 'sessions', 's1', 'sheets', final id, 'lock'] => _lock(id, body),
      ['v1', 'sessions', 's1', 'sheets', final id, 'correction'] => _ask(
        id,
        request.method == 'POST' ? body['reason'] as String : null,
      ),
      ['v1', 'sessions', 's1', 'corrections', final id, 'open'] => openSheet(id),
      _ => _json({}, 404),
    };
  }

  http.Response _page(List<Json> items) => _json({'items': items, 'nextCursor': null});

  static const Json _cupping = {
    'coffeeId': 'c2',
    'sessionId': 's1',
    'sessionName': 'Arrival sample',
    'revealedAt': '2026-12-25T06:00:00.000Z',
    'form': {'id': 'cva-affective', 'name': 'CVA affective'},
    'average': 88.25,
    'cuppers': 2,
    'notes': [
      {'id': 'jasmine', 'count': 2},
    ],
  };

  http.Response _makeLot(Json body) {
    if (lotRefusal case final status?) return _json({}, status);
    final id = body['id'] as String;
    // Like the real server: the second time changes nothing.
    lots.putIfAbsent(id, () => {...body['lot'] as Json, 'isAway': false});
    return _json({'id': id}, 201);
  }

  http.Response _changeLot(String id, Json body) {
    lots[id] = {...lots[id]!, ...body};
    return http.Response('', 204);
  }

  http.Response _make(Json body) {
    made[body['id'] as String] = body;
    // The rest of the test looks at the one session that this server has.
    return _json({'id': 's1'}, 201);
  }

  http.Response _guest(String id, String name) {
    guests[id] = name;
    links++;
    return _json({
      'id': id,
      'name': name,
      'token': 'secret-$links',
      'link': 'https://lab.test/guest#secret-$links',
    }, 201);
  }

  http.Response _sharing(String method, String coffeeId) {
    if (method == 'DELETE') {
      shared.remove(coffeeId);
      return http.Response('', 204);
    }
    if (method == 'POST') {
      shared.add(coffeeId);
      return _json({'link': 'https://lab.test/report#secret-${++links}'});
    }
    return _json({
      'share': shared.contains(coffeeId)
          ? {'madeBy': 'Abdu', 'expiresAt': '2027-03-28T08:00:00.000Z'}
          : null,
      'withScores': false,
    });
  }

  http.Response _takeOff(String id) {
    guests.remove(id);
    return http.Response('', 204);
  }

  http.Response _leaveOut(String id, String? reason) {
    if (reason == null) {
      leftOut.remove(id);
    } else {
      leftOut[id] = reason;
    }
    return http.Response('', 204);
  }

  Json? _leftOutOf(String id) => switch (leftOut[id]) {
    final reason? => {'reason': reason, 'by': 'Abdu', 'at': '2026-12-28T08:00:00.000Z'},
    null => null,
  };

  http.Response _swap() {
    isSwapped = true;
    return http.Response('', 204);
  }

  http.Response _delete() {
    isDeleted = true;
    return http.Response('', 204);
  }

  http.Response _changeSelam(String method, Json body) {
    selamsRole = method == 'PATCH' ? body['role'] as String : null;
    return http.Response('', 204);
  }

  http.Response _invite(Json body) {
    if (body['email'] == 'hanna@lab.et') return _json({}, 409);
    final invite = {'id': 'i1', ...body, 'expiresAt': '2027-01-02T06:00:00.000Z'};
    invites.add(invite);
    return _json({...invite, 'token': 'secret-token'}, 201);
  }

  http.Response _cancel(String id) {
    invites.removeWhere((invite) => invite['id'] == id);
    return http.Response('', 204);
  }

  http.Response _reveal() {
    isRevealed = true;
    return http.Response('', 204);
  }

  http.Response _save(String id, Json body) {
    final mine = sheets[id]!;
    if (isRevealed || mine['total'] != null) return _json({}, 423);
    final revision = mine['revision'] as int;
    final isRepeat =
        body['revision'] == revision - 1 &&
        jsonEncode([body['sheet'], body['notes'], body['description']]) ==
            jsonEncode([mine['sheet'], mine['notes'], mine['description']]);
    if (body['revision'] != revision && !isRepeat) return _json({}, 409);
    if (!isRepeat) {
      sheets[id] = {
        ...mine,
        'sheet': body['sheet'],
        'notes': body['notes'],
        'description': body['description'] ?? mine['description'],
        'revision': revision + 1,
      };
    }
    return _json({'revision': sheets[id]!['revision']});
  }

  /// Why a sheet has to be opened, by coffee. The coffee is also the id of the request.
  final Map<String, String> asks = {};
  final List<Json> corrections = [];

  http.Response _ask(String id, String? reason) {
    if (isRevealed) return _json({}, 423);
    if (reason == null) {
      asks.remove(id);
    } else if (sheets[id]!['total'] == null) {
      return _json({}, 409);
    } else {
      asks[id] = reason;
    }
    return http.Response('', 204);
  }

  /// What the host does.
  http.Response openSheet(String id) {
    final reason = asks.remove(id);
    if (reason == null) return _json({}, 404);
    final mine = sheets[id]!;
    corrections.add({
      'id': id,
      'coffeeId': id,
      'cupperId': 'hanna',
      'reason': reason,
      'before': mine['total'],
      'openedBy': 'Abdu',
      'openedAt': '2026-12-25T07:00:00.000Z',
    });
    sheets[id] = {...mine, 'total': null, 'revision': (mine['revision'] as int) + 1};
    return http.Response('', 204);
  }

  String? _correctionOf(String id) => asks.containsKey(id)
      ? 'asked'
      : sheets[id]!['total'] == null && corrections.any((change) => change['id'] == id)
      ? 'opened'
      : null;

  http.Response _lock(String id, Json body) {
    final mine = sheets[id]!;
    if (body['revision'] != mine['revision']) return _json({}, 409);
    final score = scoreSheet(Protocol.fromJson(protocol), Sheet.fromJson(mine['sheet'] as Json));
    mine['total'] = (score as CompleteScore).total;
    return _json({'total': mine['total']});
  }

  int get _locked => sheets.values.where((sheet) => sheet['total'] != null).length;

  /// Which kind of table it is, and whether Hanna is the helper of a double-blind one.
  String kind = 'blind';
  bool isHelper = false;
  bool isSwapped = false;
  String? heldAt;
  bool get _isDouble => kind == 'double';
  bool get _seesNames => isRevealed || kind == 'open' || (isHost && !_isDouble);

  Json get _summary => {
    'kind': kind,
    'heldAt': heldAt,
    'waitsForCodes': _isDouble && !isSwapped,
    'isHelper': isHelper,
    'id': 's1',
    'name': 'Friday 25 December table',
    'status': isRevealed ? 'revealed' : 'scoring',
    'createdAt': '2026-12-25T06:00:00.000Z',
    'isHost': isHost,
    'coffees': 2,
    'locked': _locked,
    'expected': 2,
    'mineLeft': 2 - _locked,
  };

  static const _identities = {
    'c1': {'name': 'Uraga', 'origin': 'Guji', 'process': 'natural'},
    'c2': {'name': 'Kochere', 'origin': 'Yirgacheffe', 'process': 'washed', 'lotId': 'a1b2c3'},
  };

  /// Like the server: only open tables, and lots only for judges and admins.
  Json get home {
    String stepOf(String id) => decisions[id] != null && decisions[id]!.first['verdict'] != 'hold'
        ? 'done'
        : id == 'a1b2c3'
        ? 'decide'
        : gradings[id] == null
        ? 'grade'
        : roasts[id] == null
        ? 'roast'
        : 'cup';
    final inStore = lots.keys.where((id) => lots[id]!['isAway'] == false);
    final toDecide = inStore.where((id) => stepOf(id) == 'decide');
    return {
      'tables': [if (!isDeleted && !isRevealed) _summary],
      'asks': [
        if (isHost && asks.isNotEmpty)
          {'sessionId': 's1', 'sessionName': _summary['name'], 'count': asks.length},
      ],
      'lots': role == 'cupper'
          ? null
          : {
              'steps': {
                for (final step in ['grade', 'roast', 'cup', 'decide', 'done'])
                  step: inStore.where((id) => stepOf(id) == step).length,
              },
              'toDecide': [
                for (final id in toDecide) {'id': id, 'name': lots[id]!['name'], 'average': 88.25},
              ],
            },
      'latest': [
        if (isRevealed)
          {
            'coffeeId': 'c1',
            'sessionId': 's1',
            'sessionName': _summary['name'],
            'revealedAt': '2026-12-25T08:00:00.000Z',
            'identity': _identities['c1'],
            'average': 92.25,
            'notes': [
              {'id': 'jasmine', 'count': 2},
            ],
          },
      ],
    };
  }

  Json get detail => {
    'kind': kind,
    'heldAt': heldAt,
    'helper': _isDouble
        ? {
            'id': 'h',
            'name': isHelper ? 'Hanna' : 'Selam',
            'isMe': isHelper,
            'doneAt': isSwapped ? '2026-12-25T06:00:00.000Z' : null,
          }
        : null,
    'nameTags': _isDouble && isHost && !isRevealed
        ? [
            {'tag': 'A', 'identity': _identities['c1'], 'roast': null},
            {'tag': 'B', 'identity': _identities['c2'], 'roast': null},
          ]
        : null,
    'codeTags': _isDouble && isHelper && !isRevealed
        ? [
            {'tag': 'A', 'code': '598'},
            {'tag': 'B', 'code': '390'},
          ]
        : null,
    'id': 's1',
    'name': 'Friday 25 December table',
    'status': isRevealed ? 'revealed' : 'scoring',
    'revealedAt': null,
    'isHost': isHost,
    'protocol': protocol,
    'recipe': recipe,
    'describes': describes,
    'coffees': [
      for (final (id, code) in [('c1', '390'), ('c2', '598')])
        {
          'id': id,
          'code': code,
          'identity': _seesNames ? _identities[id] : null,
          'roast': id == 'c1' && _seesNames ? roastOnTable : null,
          'pouredAt': poured[id]?.toUtc().toIso8601String(),
        },
    ],
    'cuppers': [
      {
        'id': 'hanna',
        'name': 'Hanna',
        'locked': _locked,
        'asks': [
          if (isHost)
            for (final MapEntry(key: id, value: reason) in asks.entries)
              {'id': id, 'coffeeId': id, 'reason': reason},
        ],
        'isGuest': false,
        'leftOut': _leftOutOf('hanna'),
      },
      for (final MapEntry(key: id, value: name) in guests.entries)
        {
          'id': id,
          'name': name,
          'locked': 0,
          'asks': <Json>[],
          'isGuest': true,
          'leftOut': _leftOutOf(id),
        },
    ],
    'mySheets': [
      for (final MapEntry(key: id, value: sheet) in sheets.entries)
        {...sheet, 'correction': _correctionOf(id)},
    ],
  };

  Json get results => {
    'kind': kind,
    'coffees': [
      for (final (id, code, average) in [('c1', '390', 92.25), ('c2', '598', 88.25)])
        {
          'id': id,
          'code': code,
          'identity': _identities[id],
          'average': average,
          'notes': [
            {'id': 'jasmine', 'count': 2},
            {'id': 'lemon', 'count': 1},
          ],
          'described': id == 'c1' ? described : null,
          'profile': <String, num>{},
          'cups': {'clean': 5, 'total': 5},
          'scores': [
            {'cupperId': 'hanna', 'total': average, 'ratings': <String, num>{}},
          ],
        },
    ],
    'cuppers': [
      {
        'id': 'hanna',
        'name': 'Hanna',
        'isBlind': !leftOut.containsKey('hanna'),
        'isGuest': false,
        'leftOut': _leftOutOf('hanna'),
      },
      {'id': 'abdu', 'name': 'Abdu', 'isBlind': false},
    ],
    'corrections': [
      for (final change in corrections) {...change, 'after': sheets[change['id']]!['total']},
    ],
  };
}

/// One phone. Making a second one with the same folder and vault is like opening the
/// app again after Android closed it.
final class Phone {
  Phone(this.server, {Directory? folder, MemoryVault? vault, String? google = 'google says hanna'})
    : folder = folder ?? Directory.systemTemp.createTempSync('phone'),
      vault = vault ?? MemoryVault() {
    account = Account(
      api: Api(base: 'https://lab.test', client: server.client),
      files: Files(this.folder),
      vault: this.vault,
      askGoogle: (_) async => google,
    );
  }

  final FakeServer server;
  final Directory folder;
  final MemoryVault vault;
  final sharing = FakeSharing();
  late final Account account;

  Phone openAgain() => Phone(server, folder: folder, vault: vault);
}
