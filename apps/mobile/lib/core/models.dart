import 'package:cupping_protocols/cupping_protocols.dart';

import 'description.dart';
import 'recipe.dart';
import 'roast.dart';
import 'tables.dart';

List<Json> _list(Object? value) => (value! as List<dynamic>).cast<Json>();

final class Member {
  Member.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      email = json['email'] as String,
      role = json['role'] as String;

  final String id;
  final String name;
  final String email;
  final String role;

  bool get isAdmin => role == 'admin';
  bool get maySetTable => role != 'cupper';

  Json toJson() => {'id': id, 'name': name, 'email': email, 'role': role};
}

/// An invite that nobody has used yet.
final class Invite {
  Invite.fromJson(Json json)
    : id = json['id'] as String,
      email = json['email'] as String,
      role = json['role'] as String,
      expiresAt = DateTime.parse(json['expiresAt'] as String);

  final String id;
  final String email;
  final String role;
  final DateTime expiresAt;
}

/// The first page of a list from the server.
List<T> pageItems<T>(Json page, T Function(Json) parse) => [
  for (final item in _list(page['items'])) parse(item),
];

final class Identity {
  Identity.fromJson(Json json)
    : name = json['name'] as String,
      origin = json['origin'] as String,
      process = json['process'] as String,
      lotId = json['lotId'] as String?;

  final String name;
  final String origin;
  final String process;

  /// The lot it came from. Null when it was typed in for one table.
  final String? lotId;
}

final class SessionSummary {
  SessionSummary.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      isRevealed = json['status'] == 'revealed',
      createdAt = DateTime.parse(json['createdAt'] as String),
      kind = TableKind.of(json['kind']),
      category = categories[json['category']],
      heldAt = DateTime.tryParse('${json['heldAt']}'),
      waitsForCodes = json['waitsForCodes'] == true,
      isHelper = json['isHelper'] == true,
      isHost = json['isHost'] as bool,
      coffees = json['coffees'] as int,
      locked = json['locked'] as int,
      expected = json['expected'] as int,
      mineLeft = json['mineLeft'] as int?;

  final String id;
  final String name;
  final bool isRevealed;
  final DateTime createdAt;
  final TableKind kind;

  /// What it is for, in words. Null when nobody said.
  final String? category;

  /// When it takes place. Null means as soon as it was set.
  final DateTime? heldAt;

  /// A double-blind table where the helper has not put the codes on yet.
  final bool waitsForCodes;
  final bool isHelper;
  final bool isHost;
  final int coffees;
  final int locked;
  final int expected;

  /// Coffees that this person still has to lock. Null when they do not cup here.
  final int? mineLeft;
}

final class SessionPage {
  SessionPage.fromJson(Json json)
    : items = [for (final item in _list(json['items'])) SessionSummary.fromJson(item)],
      nextCursor = json['nextCursor'] as String?;

  const SessionPage(this.items, this.nextCursor);

  final List<SessionSummary> items;
  final String? nextCursor;
}

/// One person's sheet for one coffee, as the server has it.
final class MySheet {
  const MySheet({
    required this.coffeeId,
    required this.sheet,
    required this.notes,
    required this.revision,
    required this.total,
    this.description,
    this.correction,
  });

  MySheet.fromJson(Json json)
    : coffeeId = json['coffeeId'] as String,
      sheet = json['sheet'] == null ? null : Sheet.fromJson(json['sheet'] as Json),
      notes = (json['notes'] as List<dynamic>).cast<String>(),
      description = json['description'] == null
          ? null
          : Description.fromJson(json['description'] as Json),
      revision = json['revision'] as int,
      total = (json['total'] as num?)?.toDouble(),
      correction = switch (json['correction']) {
        'asked' => CorrectionState.asked,
        'opened' => CorrectionState.opened,
        _ => null,
      };

  final String coffeeId;
  final Sheet? sheet;
  final List<String> notes;

  /// How strong each part is. Null when nothing was written down.
  final Description? description;
  final int revision;

  /// The final score, once this sheet is locked.
  final double? total;
  final CorrectionState? correction;
}

/// Asked: waits for the host. Opened: can be changed again, and is not locked yet.
enum CorrectionState { asked, opened }

/// A cupper wants to change a locked sheet. Only the host gets these.
typedef Ask = ({String id, String coffeeId, String reason});

/// [pouredAt] is when the water went in, on the clock of the server. [roast] is as hidden as
/// the name.
typedef Coffee = ({
  String id,
  String code,
  Identity? identity,
  SampleRoast? roast,
  DateTime? pouredAt,
});

/// Swaps the tags for the codes at a double-blind table.
typedef Helper = ({String name, bool isMe, bool isDone});
typedef NameTag = ({String tag, Identity identity, SampleRoast? roast});
typedef CodeTag = ({String tag, String code});

/// Why the host keeps the scores of a cupper out of every average, and who did it.
typedef LeftOut = ({String reason, String by});

LeftOut? _leftOutOf(Object? json) => switch (json) {
  final Json left => (reason: left['reason'] as String, by: left['by'] as String),
  _ => null,
};

/// [isGuest]: somebody from outside the lab, who scores through a link.
typedef Cupper = ({
  String id,
  String name,
  int locked,
  List<Ask> asks,
  bool isGuest,
  LeftOut? leftOut,
});

/// [isBlind]: whether these scores count. False also for a cupper who is left out.
typedef ResultCupper = ({String id, String name, bool isBlind, bool isGuest, LeftOut? leftOut});

final class SessionDetail {
  SessionDetail.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      isRevealed = json['status'] == 'revealed',
      isHost = json['isHost'] as bool,
      kind = TableKind.of(json['kind']),
      category = categories[json['category']],
      heldAt = DateTime.tryParse('${json['heldAt']}'),
      helper = switch (json['helper']) {
        final Json helper => (
          name: helper['name'] as String,
          isMe: helper['isMe'] as bool,
          isDone: helper['doneAt'] != null,
        ),
        _ => null,
      },
      nameTags = json['nameTags'] == null
          ? null
          : [
              for (final t in _list(json['nameTags']))
                (
                  tag: t['tag'] as String,
                  identity: Identity.fromJson(t['identity'] as Json),
                  roast: t['roast'] == null ? null : SampleRoast.fromJson(t['roast'] as Json),
                ),
            ],
      codeTags = json['codeTags'] == null
          ? null
          : [
              for (final t in _list(json['codeTags']))
                (tag: t['tag'] as String, code: t['code'] as String),
            ],
      protocol = Protocol.fromJson(json['protocol'] as Json),
      recipe = json['recipe'] == null ? null : Recipe.fromJson(json['recipe'] as Json),
      describes = json['describes'] == true,
      coffees = [
        for (final c in _list(json['coffees']))
          (
            id: c['id'] as String,
            code: c['code'] as String,
            identity: c['identity'] == null ? null : Identity.fromJson(c['identity'] as Json),
            roast: c['roast'] == null ? null : SampleRoast.fromJson(c['roast'] as Json),
            pouredAt: DateTime.tryParse('${c['pouredAt']}'),
          ),
      ],
      cuppers = [
        for (final c in _list(json['cuppers']))
          (
            id: c['id'] as String,
            name: c['name'] as String,
            locked: c['locked'] as int,
            // Missing in a session that an older version kept on this phone.
            isGuest: c['isGuest'] == true,
            leftOut: _leftOutOf(c['leftOut']),
            asks: [
              // A session that an older version kept on this phone has none.
              for (final a in _list(c['asks'] ?? const <Json>[]))
                (
                  id: a['id'] as String,
                  coffeeId: a['coffeeId'] as String,
                  reason: a['reason'] as String,
                ),
            ],
          ),
      ],
      mySheets = json['mySheets'] == null
          ? null
          : [for (final s in _list(json['mySheets'])) MySheet.fromJson(s)];

  final String id;
  final String name;
  final bool isRevealed;
  final bool isHost;
  final TableKind kind;

  /// What it is for, in words. Null when nobody said.
  final String? category;
  final DateTime? heldAt;

  /// Null at every table that is not double-blind.
  final Helper? helper;

  /// Which name has which tag. Only for the host of a double-blind table.
  final List<NameTag>? nameTags;

  /// Which tag gets which code. Only for the helper.
  final List<CodeTag>? codeTags;
  final Protocol protocol;

  /// Null for a session from before the recipes.
  final Recipe? recipe;

  /// Whether the cuppers also say how strong each part is.
  final bool describes;
  final List<Coffee> coffees;
  final List<Cupper> cuppers;
  final List<MySheet>? mySheets;

  String codeOf(String coffeeId) => coffees.firstWhere((coffee) => coffee.id == coffeeId).code;
}

typedef CoffeeResult = ({
  String id,
  String code,
  Identity identity,
  double? average,
  List<String> notes,
  Map<String, double> scores,
  Described? described,
});

/// The score after it is null when the sheet was not locked again.
typedef Correction = ({
  String coffeeId,
  String cupperId,
  String reason,
  double before,
  double? after,
  String? openedBy,
});

final class Results {
  Results.fromJson(Json json)
    : kind = TableKind.of(json['kind']),
      coffees = [
        for (final c in _list(json['coffees']))
          (
            id: c['id'] as String,
            code: c['code'] as String,
            identity: Identity.fromJson(c['identity'] as Json),
            average: (c['average'] as num?)?.toDouble(),
            notes: [for (final n in _list(c['notes'])) n['id'] as String],
            scores: {
              for (final s in _list(c['scores']))
                s['cupperId'] as String: (s['total'] as num).toDouble(),
            },
            described: c['described'] == null ? null : Described.fromJson(c['described'] as Json),
          ),
      ],
      cuppers = [
        for (final c in _list(json['cuppers']))
          (
            id: c['id'] as String,
            name: c['name'] as String,
            isBlind: c['isBlind'] as bool,
            isGuest: c['isGuest'] == true,
            leftOut: _leftOutOf(c['leftOut']),
          ),
      ],
      corrections = [
        for (final c in _list(json['corrections'] ?? const <Json>[]))
          (
            coffeeId: c['coffeeId'] as String,
            cupperId: c['cupperId'] as String,
            reason: c['reason'] as String,
            before: (c['before'] as num).toDouble(),
            after: (c['after'] as num?)?.toDouble(),
            openedBy: c['openedBy'] as String?,
          ),
      ];

  final TableKind kind;

  /// Best coffee first.
  final List<CoffeeResult> coffees;
  final List<ResultCupper> cuppers;

  /// Sheets that were opened again after their lock, in the order in which it happened.
  final List<Correction> corrections;
}

/// Whether a coffee has a link for a buyer.
final class ShareState {
  const ShareState({required this.withScores, this.madeBy, this.expiresAt});

  factory ShareState.fromJson(Json json) {
    final share = json['share'] as Json?;
    return ShareState(
      withScores: json['withScores'] as bool,
      madeBy: share?['madeBy'] as String?,
      expiresAt: share == null ? null : DateTime.parse(share['expiresAt'] as String),
    );
  }

  /// False while the scores of the form stay in the lab.
  final bool withScores;

  /// Null when there is no link that works.
  final String? madeBy;
  final DateTime? expiresAt;
}
