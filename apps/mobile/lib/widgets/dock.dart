import 'package:flutter/material.dart';

import '../theme.dart';

/// The menu that floats under the thumb. The chosen place is a gold tile.
class Dock extends StatelessWidget {
  const Dock({super.key, required this.places, required this.chosen, required this.onChoose});

  final List<({String words, IconData icon, IconData chosenIcon})> places;
  final int chosen;
  final ValueChanged<int> onChoose;

  @override
  Widget build(BuildContext context) => SafeArea(
    top: false,
    minimum: const EdgeInsets.fromLTRB(10, 0, 10, 10),
    child: Container(
      padding: const EdgeInsets.all(6),
      decoration: BoxDecoration(
        color: Palette.espresso,
        borderRadius: BorderRadius.circular(26),
        border: Border.all(color: const Color(0x38f4d59c)),
        boxShadow: const [
          BoxShadow(color: Color(0x661b100a), blurRadius: 26, offset: Offset(0, 12)),
        ],
      ),
      child: Row(
        children: [
          for (final (index, place) in places.indexed)
            Expanded(child: _item(place, index == chosen, () => onChoose(index))),
        ],
      ),
    ),
  );

  Widget _item(
    ({String words, IconData icon, IconData chosenIcon}) place,
    bool isChosen,
    VoidCallback onTap,
  ) {
    final color = isChosen ? Palette.espresso : Palette.onDark;
    return Semantics(
      button: true,
      selected: isChosen,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(20),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 180),
            constraints: const BoxConstraints(minHeight: 58),
            padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 2),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(20),
              gradient: isChosen
                  ? const LinearGradient(
                      colors: [Palette.goldLight, Palette.gold],
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                    )
                  : null,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(isChosen ? place.chosenIcon : place.icon, size: 24, color: color),
                const SizedBox(height: 2),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    place.words,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: isChosen ? FontWeight.w700 : FontWeight.w600,
                      color: color,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
