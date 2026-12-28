import 'dart:convert';

import 'package:cupping_protocols/cupping_protocols.dart' show Json, Protocol;
import 'package:flutter/foundation.dart';

import 'description.dart';
import 'lot.dart';
import 'new_id.dart';
import 'recipe.dart';
import 'tables.dart';

/// One coffee of a table that is being set.
final class DraftCoffee {
  DraftCoffee({this.name = '', this.origin = '', this.process = 'washed'});

  DraftCoffee.of(Lot lot)
    : name = lot.name,
      origin = lot.about,
      process = lot.process,
      lotId = lot.id;

  DraftCoffee.fromJson(Json json)
    : name = json['name'] as String,
      origin = json['origin'] as String,
      process = json['process'] as String,
      lotId = json['lotId'] as String?,
      usesRoast = json['usesRoast'] as bool? ?? true;

  /// With a lot, the name and the origin are only what this screen shows.
  String name;
  String origin;
  String process;
  String? lotId;

  /// Off when the sample is from a roast that nobody wrote down.
  bool usesRoast = true;

  bool get isEmpty => lotId == null && name.trim().isEmpty && origin.trim().isEmpty;

  /// The server knows the words of a lot itself.
  Json toRequest(String? Function(String lotId) roastOf) => lotId != null
      ? {'lotId': lotId, 'roastId': usesRoast ? roastOf(lotId!) : null}
      : {'name': name.trim(), 'origin': origin.trim(), 'process': process};

  Json toJson() => {
    'name': name,
    'origin': origin,
    'process': process,
    'lotId': lotId,
    'usesRoast': usesRoast,
  };
}

/// A table that is being set. Every change is kept on the phone.
final class SessionDraft extends ChangeNotifier {
  SessionDraft({
    required this.name,
    required this._keep,
    Json? saved,
    Recipe recipe = Recipe.standard,
  }) : coffees = [DraftCoffee(), DraftCoffee(), DraftCoffee()],
       recipe = RecipeDraft.of(recipe) {
    if (saved == null) return;
    try {
      final read = [
        for (final coffee in (saved['coffees'] as List<dynamic>).cast<Json>())
          DraftCoffee.fromJson(coffee),
      ];
      final cuppers = (saved['cupperIds'] as List<dynamic>).cast<String>();
      if (saved['recipe'] case final Json kept) this.recipe = RecipeDraft.fromJson(kept);
      name = saved['name'] as String;
      protocolId = saved['protocolId'] as String?;
      describes = saved['describes'] == true;
      kind = TableKind.of(saved['kind']);
      codes = saved['codes'] as String? ?? codes;
      category = saved['category'] as String?;
      helperId = saved['helperId'] as String?;
      heldAt = DateTime.tryParse('${saved['heldAt']}');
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
  RecipeDraft recipe;
  String name;

  /// Null until somebody chooses another form than the first.
  String? protocolId;

  /// Whether the cuppers also say how strong each part is.
  bool describes = false;
  TableKind kind = TableKind.blind;

  /// One of [codeStyles].
  String codes = 'digits';

  /// One of [categories]. Null when nobody said.
  String? category;

  /// Swaps the tags for the codes. Only a double-blind table has one.
  String? helperId;

  /// Null means now.
  DateTime? heldAt;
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

  /// Puts a lot on the table, in the first empty place. A lot that is there stays once.
  void addLot(Lot lot) {
    if (coffees.any((coffee) => coffee.lotId == lot.id)) return;
    final empty = coffees.indexWhere((coffee) => coffee.isEmpty);
    if (empty < 0 && coffees.length == maxCoffees) return;
    change(() {
      if (empty < 0) {
        coffees.add(DraftCoffee.of(lot));
      } else {
        coffees[empty] = DraftCoffee.of(lot);
      }
    });
  }

  /// What is still missing, in words. Null when the table can be set.
  String? get missing {
    if (name.trim().isEmpty) return 'Give the session a name.';
    final empty = coffees.indexWhere((coffee) => coffee.name.trim().isEmpty);
    if (empty >= 0) return 'Give coffee ${empty + 1} a name, or remove it.';
    if (recipe.missing case final missing?) return missing;
    if (kind == TableKind.doubleBlind && helperId == null) {
      return 'Choose who swaps the tags for the codes.';
    }
    if (cupperIds.isEmpty) return 'Choose who will cup.';
    if (cupperIds.length > maxCuppers) return 'Choose $maxCuppers cuppers at most.';
    return null;
  }

  /// The request. The same table keeps its id when it is sent again after a lost
  /// answer, so the server does not make it twice. A changed table is a new one.
  Json toRequest(Protocol form, String? Function(String lotId) roastOf) {
    final table = {
      'name': name.trim(),
      'protocolId': form.id,
      'coffees': [for (final coffee in coffees) coffee.toRequest(roastOf)],
      'cupperIds': [...cupperIds],
      'recipe': recipe.recipe.toJson(),
      'describes': describes && canDescribe(form),
      'kind': kind.id,
      'codes': codes,
      'category': category,
      'heldAt': heldAt?.toUtc().toIso8601String(),
      'helperId': kind == TableKind.doubleBlind ? helperId : null,
    };
    final content = jsonEncode(table);
    if (_sentId == null || _sentTable != content) {
      _sentId = newId();
      _sentTable = content;
      _save();
    }
    return {'id': _sentId, ...table};
  }

  void _save() => _keep({
    'name': name,
    'protocolId': protocolId,
    'describes': describes,
    'kind': kind.id,
    'codes': codes,
    'category': category,
    'helperId': helperId,
    'heldAt': heldAt?.toUtc().toIso8601String(),
    'coffees': [for (final coffee in coffees) coffee.toJson()],
    'cupperIds': [...cupperIds],
    'recipe': recipe.toJson(),
    'sentId': _sentId,
    'sentTable': _sentTable,
  });
}
