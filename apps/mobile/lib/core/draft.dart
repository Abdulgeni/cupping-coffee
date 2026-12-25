import 'dart:convert';
import 'dart:math';

import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter/foundation.dart';

/// One coffee of a table that is being set.
final class DraftCoffee {
  DraftCoffee({this.name = '', this.origin = '', this.process = 'washed'});

  DraftCoffee.fromJson(Json json)
    : name = json['name'] as String,
      origin = json['origin'] as String,
      process = json['process'] as String;

  String name;
  String origin;
  String process;

  Json toJson() => {'name': name.trim(), 'origin': origin.trim(), 'process': process};
}

String _newId() {
  final random = Random.secure();
  final bytes = [for (var i = 0; i < 16; i++) random.nextInt(256)];
  bytes[6] = bytes[6] & 0x0f | 0x40;
  bytes[8] = bytes[8] & 0x3f | 0x80;
  final hex = [for (final b in bytes) b.toRadixString(16).padLeft(2, '0')].join();
  return [
    hex.substring(0, 8),
    hex.substring(8, 12),
    hex.substring(12, 16),
    hex.substring(16, 20),
    hex.substring(20),
  ].join('-');
}

/// A table that is being set. Every change is kept on the phone.
final class SessionDraft extends ChangeNotifier {
  SessionDraft({required this.name, required this._keep, Json? saved})
    : coffees = [DraftCoffee(), DraftCoffee(), DraftCoffee()] {
    if (saved == null) return;
    try {
      final read = [
        for (final coffee in (saved['coffees'] as List<dynamic>).cast<Json>())
          DraftCoffee.fromJson(coffee),
      ];
      final cuppers = (saved['cupperIds'] as List<dynamic>).cast<String>();
      name = saved['name'] as String;
      protocolId = saved['protocolId'] as String?;
      _sentId = saved['sentId'] as String?;
      _sentTable = saved['sentTable'] as String?;
      cupperIds.addAll(cuppers);
      coffees
        ..clear()
        ..addAll(read);
    } on TypeError {
      // Kept by an older version of the app. Start with an empty table.
    }
  }

  static const maxCoffees = 12;
  static const maxCuppers = 20;

  final void Function(Json draft) _keep;
  final List<DraftCoffee> coffees;
  final Set<String> cupperIds = {};
  String name;

  /// Null until somebody chooses another form than the first.
  String? protocolId;
  String? _sentId;
  String? _sentTable;

  void change(VoidCallback edit) {
    edit();
    _save();
    notifyListeners();
  }

  void toggleCupper(String id) => change(() {
    if (!cupperIds.remove(id)) cupperIds.add(id);
  });

  /// What is still missing, in words. Null when the table can be set.
  String? get missing {
    if (name.trim().isEmpty) return 'Give the session a name.';
    final empty = coffees.indexWhere((coffee) => coffee.name.trim().isEmpty);
    if (empty >= 0) return 'Give coffee ${empty + 1} a name, or remove it.';
    if (cupperIds.isEmpty) return 'Choose who will cup.';
    if (cupperIds.length > maxCuppers) return 'Choose $maxCuppers cuppers at most.';
    return null;
  }

  /// The request. The same table keeps its id when it is sent again after a lost
  /// answer, so the server does not make it twice. A changed table is a new one.
  Json toRequest(String firstProtocolId) {
    final table = {
      'name': name.trim(),
      'protocolId': protocolId ?? firstProtocolId,
      'coffees': [for (final coffee in coffees) coffee.toJson()],
      'cupperIds': [...cupperIds],
    };
    final content = jsonEncode(table);
    if (_sentId == null || _sentTable != content) {
      _sentId = _newId();
      _sentTable = content;
      _save();
    }
    return {'id': _sentId, ...table};
  }

  void _save() => _keep({
    'name': name,
    'protocolId': protocolId,
    'coffees': [
      for (final coffee in coffees)
        {'name': coffee.name, 'origin': coffee.origin, 'process': coffee.process},
    ],
    'cupperIds': [...cupperIds],
    'sentId': _sentId,
    'sentTable': _sentTable,
  });
}
