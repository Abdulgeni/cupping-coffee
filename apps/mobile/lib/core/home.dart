import 'package:cupping_protocols/cupping_protocols.dart' show Json;

import 'models.dart';
import 'steps.dart';
import 'tables.dart';

List<Json> _list(Object? value) => (value! as List<dynamic>).cast<Json>();

/// A lot that waits for a decision.
typedef ToDecide = ({String id, String name, double average});

/// A coffee of one of the last tables.
typedef LatestCoffee = ({
  String coffeeId,
  String sessionId,
  DateTime revealedAt,
  Identity identity,
  double average,
  List<String> notes,
});

/// The first screen: what waits for this person, and what the lab found last.
final class Home {
  Home.fromJson(Json json)
    : tables = [for (final table in _list(json['tables'])) SessionSummary.fromJson(table)],
      asks = [
        for (final ask in _list(json['asks']))
          (
            sessionId: ask['sessionId'] as String,
            name: ask['sessionName'] as String,
            count: ask['count'] as int,
          ),
      ],
      steps = switch (json['lots']) {
        final Json lots => {
          for (final step in Step.values) step: (lots['steps'] as Json)[step.name] as int,
        },
        _ => null,
      },
      toDecide = [
        if (json['lots'] case final Json lots)
          for (final lot in _list(lots['toDecide']))
            (
              id: lot['id'] as String,
              name: lot['name'] as String,
              average: (lot['average'] as num).toDouble(),
            ),
      ],
      latest = [
        for (final coffee in _list(json['latest']))
          (
            coffeeId: coffee['coffeeId'] as String,
            sessionId: coffee['sessionId'] as String,
            revealedAt: DateTime.parse(coffee['revealedAt'] as String),
            identity: Identity.fromJson(coffee['identity'] as Json),
            average: (coffee['average'] as num).toDouble(),
            notes: [for (final note in _list(coffee['notes'])) note['id'] as String],
          ),
      ];

  final List<SessionSummary> tables;
  final List<({String sessionId, String name, int count})> asks;

  /// How many lots wait for each step. Null for a cupper, who must not see them.
  final Map<Step, int>? steps;
  final List<ToDecide> toDecide;
  final List<LatestCoffee> latest;

  /// What waits for this person, the most urgent first: a table needs its codes, a cup gets cold, a cupper waits for an
  /// answer, a table waits for its names, and a lot can wait until tomorrow. The website has
  /// the same rule in `packages/contracts/src/home.ts`, and `home.json` checks both.
  List<Todo> todos({required bool mayDecide, required DateTime now}) => [
    for (final table in tables)
      if (table.waitsForCodes && table.isHelper && isDue(table.heldAt, now))
        ToSwap(table.id, table.name),
    for (final table in tables)
      if (table.mineLeft case final left?
          when left > 0 && !table.waitsForCodes && isDue(table.heldAt, now))
        ToScore(table.id, table.name, left),
    for (final ask in asks) ToOpen(ask.sessionId, ask.name, ask.count),
    for (final table in tables)
      if (table.isHost && table.expected > 0 && table.locked == table.expected)
        ToReveal(table.id, table.name),
    if (mayDecide)
      for (final lot in toDecide) ToDecideAbout(lot.id, lot.name, lot.average),
  ];
}

sealed class Todo {
  const Todo(this.id, this.name);

  /// The session, or the lot.
  final String id;
  final String name;
}

/// The helper of a double-blind table has to put the codes on.
final class ToSwap extends Todo {
  const ToSwap(super.id, super.name);
}

final class ToScore extends Todo {
  const ToScore(super.id, super.name, this.left);
  final int left;
}

/// Locked sheets that a cupper wants to correct.
final class ToOpen extends Todo {
  const ToOpen(super.id, super.name, this.count);
  final int count;
}

final class ToReveal extends Todo {
  const ToReveal(super.id, super.name);
}

final class ToDecideAbout extends Todo {
  const ToDecideAbout(super.id, super.name, this.average);
  final double average;
}
