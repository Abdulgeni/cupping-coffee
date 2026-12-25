import 'package:flutter/material.dart';

import '../theme.dart';

/// Something that is pressed to choose it.
class Choice extends StatelessWidget {
  const Choice({
    super.key,
    required this.isChosen,
    required this.onTap,
    required this.child,
    required this.color,
    this.label,
    this.minHeight = 48,
    this.radius = 8,
    this.border,
    this.padding = EdgeInsets.zero,
    this.alignment = Alignment.center,
  });

  final bool isChosen;
  final VoidCallback? onTap;
  final Widget child;
  final Color color;

  /// What a screen reader says in place of the text.
  final String? label;
  final double minHeight;
  final double radius;
  final BorderSide? border;
  final EdgeInsets padding;
  final Alignment alignment;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    selected: isChosen,
    enabled: onTap != null,
    label: label,
    excludeSemantics: label != null,
    onTap: label == null ? null : onTap,
    child: Material(
      color: color,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(radius),
        side: border ?? BorderSide.none,
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: minHeight),
          child: Padding(
            padding: padding,
            child: Align(alignment: alignment, widthFactor: 1, heightFactor: 1, child: child),
          ),
        ),
      ),
    ),
  );
}

/// One line of a list to choose from.
class ChoiceRow extends StatelessWidget {
  const ChoiceRow(
    this.text, {
    super.key,
    required this.isChosen,
    required this.onTap,
    this.isSingle = false,
  });

  final String text;
  final bool isChosen;
  final VoidCallback onTap;

  /// Only one line of the list can be chosen.
  final bool isSingle;

  @override
  Widget build(BuildContext context) => Semantics(
    checked: isSingle ? null : isChosen,
    selected: isSingle ? isChosen : null,
    inMutuallyExclusiveGroup: isSingle,
    button: true,
    child: InkWell(
      onTap: onTap,
      child: Container(
        constraints: const BoxConstraints(minHeight: 56),
        decoration: const BoxDecoration(
          border: Border(bottom: BorderSide(color: Palette.line)),
        ),
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Row(
          children: [
            Icon(switch ((isSingle, isChosen)) {
              (true, true) => Icons.radio_button_checked,
              (true, false) => Icons.radio_button_unchecked,
              (false, true) => Icons.check_box_rounded,
              (false, false) => Icons.check_box_outline_blank_rounded,
            }, color: isChosen ? Palette.goldDark : Palette.muted),
            const SizedBox(width: 14),
            Expanded(child: Text(text, style: isChosen ? bold : null)),
          ],
        ),
      ),
    ),
  );
}
