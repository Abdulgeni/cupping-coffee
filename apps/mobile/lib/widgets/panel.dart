import 'package:flutter/material.dart';

import '../theme.dart';

/// A sheet of porcelain on the warm ground, or a dark one for the thing that matters most.
class Panel extends StatelessWidget {
  const Panel({
    super.key,
    required this.child,
    this.isDark = false,
    this.padding = const EdgeInsets.all(18),
  });

  final Widget child;
  final bool isDark;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Container(
    padding: padding,
    decoration: BoxDecoration(
      color: isDark ? Palette.espresso : Palette.porcelain,
      borderRadius: panelCorners,
      border: isDark ? null : Border.all(color: Palette.line),
      boxShadow: const [BoxShadow(color: Color(0x1f40220a), blurRadius: 24, offset: Offset(0, 10))],
    ),
    child: child,
  );
}

/// A card that is pressed as a whole, with a ripple inside its corners.
class TapCard extends StatelessWidget {
  const TapCard({super.key, required this.child, required this.onTap});

  final Widget child;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Material(
      color: Palette.porcelain,
      elevation: 3,
      shadowColor: const Color(0x3340220a),
      shape: const RoundedRectangleBorder(
        borderRadius: panelCorners,
        side: BorderSide(color: Palette.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(onTap: onTap, child: child),
    ),
  );
}
