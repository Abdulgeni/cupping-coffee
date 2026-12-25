import 'package:cupping_protocols/cupping_protocols.dart' show Flavors;
import 'package:flutter/material.dart';

import '../theme.dart';
import 'sheet_editor.dart' show Choice;

const _onDark = TextStyle(color: Palette.onDark);

class NotesPicker extends StatefulWidget {
  const NotesPicker({
    super.key,
    required this.flavors,
    required this.chosen,
    required this.onChange,
    required this.bowl,
  });

  final Flavors flavors;
  final List<String> chosen;
  final void Function(List<String> notes) onChange;
  final Widget bowl;

  @override
  State<NotesPicker> createState() => _NotesPickerState();
}

class _NotesPickerState extends State<NotesPicker> {
  late String _familyId = widget.flavors.families.first.id;

  void _toggle(String id) => widget.onChange(
    widget.chosen.contains(id)
        ? [
            for (final note in widget.chosen)
              if (note != id) note,
          ]
        : [...widget.chosen, id],
  );

  @override
  Widget build(BuildContext context) {
    final isFull = widget.chosen.length >= Flavors.maxNotes;
    final family = widget.flavors.families.firstWhere((f) => f.id == _familyId);
    return Container(
      color: Palette.roast,
      padding: const EdgeInsets.fromLTRB(12, 40, 12, 48),
      child: Column(
        children: [
          widget.bowl,
          const SizedBox(height: 28),
          if (widget.chosen.isEmpty)
            const Text(
              'Choose up to ${Flavors.maxNotes} flavors. Each one colors the crema.',
              style: _onDark,
              textAlign: TextAlign.center,
            )
          else
            Wrap(
              alignment: WrapAlignment.center,
              spacing: 8,
              runSpacing: 8,
              children: [for (final id in widget.chosen) _chosen(id)],
            ),
          const SizedBox(height: 28),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                flex: 9,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (final f in widget.flavors.families)
                      Choice(
                        isChosen: f.id == _familyId,
                        onTap: () => setState(() => _familyId = f.id),
                        color: f.id == _familyId ? Palette.bark : Palette.roast,
                        minHeight: 52,
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                        alignment: Alignment.centerLeft,
                        child: Row(
                          children: [
                            _Dot(f.color),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                f.name,
                                style: TextStyle(
                                  fontSize: 15,
                                  height: 1.2,
                                  color: Colors.white,
                                  fontWeight: f.id == _familyId ? FontWeight.w600 : null,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                flex: 11,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (final note in family.notes)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: _word(note.id, note.name, isFull: isFull),
                      ),
                    if (isFull)
                      const Text(
                        'That is ${Flavors.maxNotes}. Remove one to add another.',
                        style: _onDark,
                      ),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _word(String id, String name, {required bool isFull}) {
    final isChosen = widget.chosen.contains(id);
    final isOff = isFull && !isChosen;
    return Choice(
      isChosen: isChosen,
      onTap: isOff ? null : () => _toggle(id),
      color: isChosen ? Palette.chosen : Palette.bark,
      minHeight: 56,
      radius: 28,
      padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 8),
      alignment: Alignment.centerLeft,
      child: Text(
        name,
        style: TextStyle(
          fontSize: 17,
          height: 1.2,
          fontWeight: isChosen ? FontWeight.w600 : null,
          color: isChosen
              ? Palette.espresso
              : isOff
              ? const Color(0xffa58c78)
              : Colors.white,
        ),
      ),
    );
  }

  Widget _chosen(String id) {
    final note = widget.flavors.find(id);
    return Choice(
      isChosen: true,
      onTap: () => _toggle(id),
      label: 'Remove ${note?.name ?? id}',
      color: Palette.bark,
      radius: 24,
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (note != null) ...[_Dot(note.color), const SizedBox(width: 10)],
          Flexible(
            child: Text(note?.name ?? id, style: const TextStyle(color: Colors.white)),
          ),
          const SizedBox(width: 8),
          const Icon(Icons.close_rounded, size: 18, color: Palette.onDark),
        ],
      ),
    );
  }
}

class _Dot extends StatelessWidget {
  const _Dot(this.color);

  final String color;

  @override
  Widget build(BuildContext context) => Container(
    width: 14,
    height: 14,
    decoration: BoxDecoration(shape: BoxShape.circle, color: colorOf(color)),
  );
}
