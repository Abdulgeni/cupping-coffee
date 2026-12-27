import 'package:clock/clock.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;

import 'decision.dart';
import 'lot.dart';
import 'lot_outbox.dart';
import 'new_id.dart';

/// Decisions about lots that were made on this phone.
final class Decisions extends LotOutbox<Choosing> {
  Decisions({
    required super.api,
    required super.files,
    required super.prefix,
    required super.lots,
    required super.after,
  }) : super(name: 'decisions', valueKey: 'decision');

  @override
  Choosing read(Json json) => (
    verdict: json['verdict'] as String,
    reason: json['reason'] as String,
    basis: basisFrom(json['basis'] as Json),
    facts: Facts.fromJson(json['facts'] as Json),
  );
  @override
  Json write(Choosing value) => {
    'verdict': value.verdict,
    'reason': value.reason,
    'basis': basisToJson(value.basis),
    'facts': value.facts.toJson(),
  };

  @override
  ({String method, String path, Json body}) request(String id, Waiting<Choosing> waiting, int ago) {
    // The server makes its own copy of the facts.
    final (:verdict, :reason, :basis, facts: _) = waiting.value;
    return (
      method: 'POST',
      path: '/v1/lots/${Uri.encodeComponent(waiting.lotId)}/decisions',
      body: {
        'id': id,
        'ago': ago,
        'verdict': verdict,
        'reason': reason,
        'basis': basisToJson(basis),
      },
    );
  }

  @override
  bool isIn(LotDetail lot, String id, Waiting<Choosing> waiting) =>
      lot.decisions.any((decision) => decision.id == id);

  @override
  Map<int, String> get problems => const {
    403: 'Only an admin can decide about a lot.',
    404: 'This lot does not exist any more.',
    409: 'Something new came in about this lot. Look at it, then decide again.',
  };

  void add(String lotId, Choosing decision) => put(newId(), lotId, clock.now(), decision);

  /// The ones that the server does not have. Newest first.
  List<Decision> waitingFor(String lotId) => [
    for (final MapEntry(key: id, value: (lotId: _, :at, :value, refusal: _)) in of(lotId))
      Decision(
        id: id,
        decidedAt: at.add(api.ahead),
        verdict: value.verdict,
        reason: value.reason,
        basis: value.basis,
        facts: value.facts,
      ),
  ];

  String _draftKey(String lotId) => '$prefix:decision-draft:$lotId';

  /// The words that were not saved yet, for when Android closes the app in between.
  ({String verdict, String reason}) draftOf(String lotId) {
    final saved = files.read(_draftKey(lotId));
    return (verdict: '${saved?['verdict'] ?? ''}', reason: '${saved?['reason'] ?? ''}');
  }

  void keepDraft(String lotId, String verdict, String reason) =>
      files.write(_draftKey(lotId), {'verdict': verdict, 'reason': reason});
  void forgetDraft(String lotId) => files.delete(_draftKey(lotId));
}
