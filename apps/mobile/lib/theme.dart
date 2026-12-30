import 'package:flutter/material.dart';

abstract final class Palette {
  static const espresso = Color(0xff1b100a);
  static const roast = Color(0xff2a180e);
  static const bark = Color(0xff472c1b);
  static const gold = Color(0xffd9a257);
  static const goldLight = Color(0xfff4d59c);
  static const goldDark = Color(0xffb9772f);
  static const chosen = Color(0xfff0c883);
  static const crema = Color(0xfff2e5d0);
  static const ground = Color(0xfff6eee1);
  static const porcelain = Color(0xfffffbf5);
  static const line = Color(0xffe6d6bf);
  static const muted = Color(0xff6b5443);
  static const onDark = Color(0xffe9d9c3);
  static const defect = Color(0xffa3271b);
  static const goldInk = Color(0xff7d4c14);
  static const greenInk = Color(0xff3f5a2c);
}

Color colorOf(String hex) => Color(0xff000000 | int.parse(hex.substring(1), radix: 16));

/// Marcellus, for names, scores and titles.
TextStyle title(double size, {Color color = Palette.espresso}) =>
    TextStyle(fontFamily: 'Marcellus', fontSize: size, height: 1.08, color: color);

/// For scores, codes and counts: letters of the same width, and a 0 that is no O.
TextStyle number(double size, {Color color = Palette.espresso}) => TextStyle(
  fontFamily: 'InstrumentSans',
  fontSize: size,
  height: 1.08,
  letterSpacing: size * -0.03,
  fontWeight: FontWeight.w600,
  color: color,
);

const bold = TextStyle(fontWeight: FontWeight.w600);
const quiet = TextStyle(color: Palette.muted);

/// The space at both sides of every screen.
const gap = 20.0;

/// The corners of the sheets and cards.
const panelCorners = BorderRadius.all(Radius.circular(20));

/// The corners of everything that is pressed or filled in.
const corners = BorderRadius.all(Radius.circular(12));

ThemeData buildTheme() {
  const border = OutlineInputBorder(
    borderRadius: BorderRadius.all(Radius.circular(10)),
    borderSide: BorderSide(color: Color(0xffa98f76)),
  );
  return ThemeData(
    fontFamily: 'InstrumentSans',
    scaffoldBackgroundColor: Palette.ground,
    colorScheme: ColorScheme.fromSeed(
      seedColor: Palette.goldDark,
      primary: Palette.goldDark,
      onPrimary: Palette.espresso,
      surface: Palette.porcelain,
      onSurface: Palette.espresso,
      error: Palette.defect,
    ),
    textTheme: const TextTheme(
      bodyMedium: TextStyle(fontSize: 16, height: 1.45, color: Palette.espresso),
      bodyLarge: TextStyle(fontSize: 16, color: Palette.espresso),
    ),
    inputDecorationTheme: const InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: EdgeInsets.all(16),
      border: border,
      enabledBorder: border,
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.all(Radius.circular(10)),
        borderSide: BorderSide(color: Palette.goldDark, width: 2),
      ),
    ),
    datePickerTheme: const DatePickerThemeData(
      backgroundColor: Palette.porcelain,
      surfaceTintColor: Colors.transparent,
    ),
    timePickerTheme: TimePickerThemeData(
      backgroundColor: Palette.porcelain,
      dialBackgroundColor: Palette.crema,
      hourMinuteColor: WidgetStateColor.resolveWith(
        (states) => states.contains(WidgetState.selected) ? Palette.chosen : Palette.crema,
      ),
      hourMinuteTextColor: Palette.espresso,
    ),
    textButtonTheme: const TextButtonThemeData(
      style: ButtonStyle(foregroundColor: WidgetStatePropertyAll(Palette.espresso)),
    ),
    dialogTheme: const DialogThemeData(
      backgroundColor: Palette.porcelain,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(16))),
    ),
  );
}
