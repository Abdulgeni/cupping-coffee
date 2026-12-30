import 'package:addis_cupping/app.dart';
import 'package:addis_cupping/core/green.dart';
import 'package:addis_cupping/core/roast.dart';
import 'package:addis_cupping/core/table_tools.dart';
import 'package:addis_cupping/widgets/bowl.dart';
import 'package:addis_cupping/widgets/controls.dart';
import 'package:addis_cupping/widgets/strength.dart';
import 'package:clock/clock.dart';
import 'package:cupping_protocols/cupping_protocols.dart' show Json;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

void main() {
  setUp(() => Bowl.draw = (options) async => drawForScreen(options));

  Future<Phone> open(WidgetTester tester, Phone phone, {double textScale = 1}) async {
    tester.view
      ..physicalSize = const Size(390, 844)
      ..devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = textScale;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    addTearDown(() => phone.account.lab?.dispose());
    await phone.account.start();
    await tester.pumpWidget(
      CuppingApp(
        key: UniqueKey(),
        account: phone.account,
        flavors: flavors,
        sharing: phone.sharing,
      ),
    );
    await tester.pumpAndSettle();
    return phone;
  }

  Future<Phone> signedIn(WidgetTester tester, FakeServer server, {double textScale = 1}) async {
    final phone = Phone(server);
    await phone.account.signIn('hanna@lab.et', 'right password');
    return open(tester, phone, textScale: textScale);
  }

  Future<void> tap(WidgetTester tester, String text) async {
    final found = find.text(text).last;
    await tester.ensureVisible(found);
    await tester.pumpAndSettle();
    await tester.tap(found);
    await tester.pumpAndSettle();
  }

  /// The back button of the phone.
  Future<void> goBack(WidgetTester tester) async {
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
  }

  /// Gives the open coffee the same number everywhere.
  Future<void> rateAll(WidgetTester tester, String number) async {
    for (var i = 0; i < 8; i++) {
      await tap(tester, number);
    }
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
  }

  Future<void> openScoring(WidgetTester tester) async {
    await tap(tester, 'Friday 25 December table');
    await tap(tester, 'Score the coffees');
  }

  testWidgets('from the sign-in page to the reveal', (tester) async {
    final server = FakeServer();
    await open(tester, Phone(server));
    await tester.enterText(find.byType(TextField).first, 'hanna@lab.et');
    await tester.enterText(find.byType(TextField).last, 'right password');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(find.textContaining(', Hanna'), findsOneWidget);
    expect(find.text('You have 2 coffees to score'), findsOneWidget);

    await tap(tester, 'Friday 25 December table');
    expect(find.text('390'), findsOneWidget);
    expect(find.text('Uraga'), findsNothing);

    await tap(tester, 'Score the coffees');
    expect(find.text('8 left to rate'), findsOneWidget);
    await rateAll(tester, '7');
    expect(find.text('89.50'), findsOneWidget);
    expect(find.text('Saved'), findsOneWidget);
    await tap(tester, 'Jasmine');
    await tap(tester, 'Next coffee');
    await rateAll(tester, '5');
    expect(server.sheets['c1']!['notes'], ['jasmine']);

    await tap(tester, 'Lock my sheets');
    await tap(tester, 'Lock them');
    expect(server.sheets['c1']!['total'], 89.5);
    expect(server.sheets['c2']!['total'], 79);
    expect(find.textContaining('Your sheets are locked'), findsOneWidget);

    // The table looks again by itself while it is open.
    server.isRevealed = true;
    await tester.pump(const Duration(seconds: 6));
    await tester.pumpAndSettle();
    expect(find.text('First of two'), findsOneWidget);
    expect(find.text('Uraga'), findsNWidgets(2));
    expect(find.textContaining('Abdu set this table'), findsOneWidget);
  });

  testWidgets('scores with a form that the lab made, also with large letters', (tester) async {
    final server = FakeServer(protocol: house);
    await signedIn(tester, server, textScale: 2);
    await openScoring(tester);
    expect(find.text('5 left to rate'), findsOneWidget);
    for (final part in ['Fragrance', 'Flavor', 'Acidity', 'Body', 'Overall']) {
      // The first of the two is the small tile, so the second tap chooses the part.
      await tester.ensureVisible(find.text(part).first);
      await tester.pumpAndSettle();
      await tester.tap(find.text(part).first);
      await tester.pumpAndSettle();
      await tap(tester, '8');
      await tap(tester, '.50');
    }
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
    expect(find.text('86.50'), findsOneWidget);
    expect(server.sheets['c1']!['sheet']['protocolId'], 'own-test-form');
    expect(tester.takeException(), isNull);
  });

  Future<void> type(WidgetTester tester, String label, String text, {int at = 0}) async {
    final field = find.descendant(
      of: find.widgetWithText(Labelled, label).at(at),
      matching: find.byType(TextField),
    );
    await tester.ensureVisible(field);
    await tester.enterText(field, text);
    await tester.pumpAndSettle();
  }

  /// Scores both coffees and locks them.
  Future<void> scoreAndLock(WidgetTester tester) async {
    await openScoring(tester);
    await rateAll(tester, '7');
    await tap(tester, 'Next coffee');
    await rateAll(tester, '5');
    await tap(tester, 'Lock my sheets');
    await tap(tester, 'Lock them');
  }

  testWidgets('a cupper corrects a locked sheet after the host opened it', (tester) async {
    final server = FakeServer();
    await signedIn(tester, server);
    await scoreAndLock(tester);

    await tap(tester, 'Fix a mistake');
    await tap(tester, 'Ask the host');
    expect(find.text('Choose the coffee.'), findsOneWidget);
    await tap(tester, '598');
    await tap(tester, 'Ask the host');
    expect(find.text('Write what went wrong.'), findsOneWidget);
    await type(tester, 'What went wrong?', 'I meant 7');
    server.isOnline = false;
    await tap(tester, 'Ask the host');
    expect(find.textContaining('The server did not answer'), findsOneWidget);
    server.isOnline = true;
    await tap(tester, 'Ask the host');
    expect(find.textContaining('You asked to change 598'), findsOneWidget);

    server.openSheet('c2');
    await tester.pump(const Duration(seconds: 6));
    await tester.pumpAndSettle();
    expect(find.textContaining('598 is open again'), findsOneWidget);
    await tap(tester, 'Score 1 coffee');
    // The ratings are still there, and the phone does not think that it is locked.
    expect(find.text('79.00'), findsOneWidget);
    // One wrong rating is changed. The others stay.
    await tap(tester, '7');
    await tap(tester, 'Lock my sheets');
    expect(find.textContaining('scores for 1 coffee final'), findsOneWidget);
    await tap(tester, 'Lock them');
    expect(server.sheets['c2']!['total'], 80.25);

    server.isRevealed = true;
    await tester.pump(const Duration(seconds: 6));
    await tester.pumpAndSettle();
    expect(find.text('Hanna, 598'), findsOneWidget);
    expect(find.text('79.00 before, 80.25 after'), findsOneWidget);
    expect(find.textContaining('\u201cI meant 7\u201d Opened by Abdu.'), findsOneWidget);
  });

  testWidgets('a cupper takes a request back, and a host opens one', (tester) async {
    final server = FakeServer(isHost: true, role: 'judge');
    await signedIn(tester, server, textScale: 2);
    tester.view.physicalSize = const Size(320, 640);
    await tester.pumpAndSettle();
    await scoreAndLock(tester);
    Future<void> ask() async {
      await tap(tester, 'Fix a mistake');
      await tap(tester, '390');
      await type(tester, 'What went wrong?', 'A wrong tap');
      await tap(tester, 'Ask the host');
    }

    await ask();
    await tap(tester, 'Take it back');
    expect(server.asks, isEmpty);
    expect(find.textContaining('wants to change'), findsNothing);

    await ask();
    await tap(tester, 'Reveal the coffees');
    expect(find.textContaining('Still wants to fix a mistake: Hanna'), findsOneWidget);
    await tap(tester, 'Go back');
    await tap(tester, 'Open the sheet');
    await tap(tester, 'Open it');
    expect(server.sheets['c1']!['total'], isNull);
    expect(find.textContaining('390 is open again'), findsOneWidget);
    expect(find.textContaining('wants to change'), findsNothing);
  });

  testWidgets('works without internet, and sends everything when it is back', (tester) async {
    final server = FakeServer();
    final phone = await signedIn(tester, server);
    server.isOnline = false;
    await openScoring(tester);
    await tap(tester, '8');
    await tester.pump(const Duration(seconds: 1));
    await tester.pump();
    expect(find.text('No connection. Kept on this phone.'), findsOneWidget);
    expect(server.sheets['c1']!['revision'], 0);

    // Android closes the app. It opens again at the same coffee, still offline.
    phone.account.lab!.dispose();
    await tester.pumpWidget(const SizedBox());
    final again = phone.openAgain();
    await open(tester, again);
    expect(find.text('Next coffee'), findsOneWidget);
    expect(find.bySemanticsLabel('Fragrance, 8'), findsOneWidget);

    server.isOnline = true;
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    expect(find.text('7 left to rate'), findsOneWidget);
    final sheet = server.sheets['c1']!['sheet'] as Json;
    expect(sheet['ratings'], {'fragrance': 8});
  });

  testWidgets('a lost answer does not make a conflict', (tester) async {
    final server = FakeServer()..losesAnswers = true;
    await signedIn(tester, server);
    await openScoring(tester);
    await tap(tester, '8');
    await tester.pump(const Duration(seconds: 1));
    server.losesAnswers = false;
    await tap(tester, '7');
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    expect(find.text('6 left to rate'), findsOneWidget);
    expect(server.sheets['c1']!['revision'], 2);
  });

  testWidgets('says so when another device was faster, and can load that version', (tester) async {
    final server = FakeServer();
    await signedIn(tester, server);
    await openScoring(tester);
    server.sheets['c1'] = {
      ...server.sheets['c1']!,
      'revision': 4,
      'sheet': {
        'protocolId': 'cva-affective',
        'protocolVersion': 1,
        'ratings': {'aroma': 3},
        'cups': [
          for (var i = 0; i < 5; i++) {'mark': 'same', 'failed': <String>[]},
        ],
      },
    };
    await tap(tester, '8');
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
    await tap(tester, 'Load the newest version');
    expect(find.bySemanticsLabel('Aroma, 3'), findsOneWidget);
    expect(find.bySemanticsLabel('Fragrance, not rated'), findsOneWidget);
  });

  testWidgets('the host sees the names and can reveal the coffees', (tester) async {
    final server = FakeServer(isHost: true);
    server.sheets['c1']!['total'] = 90.0;
    await signedIn(tester, server);
    await tap(tester, 'Friday 25 December table');
    expect(find.text('Uraga'), findsOneWidget);
    await tap(tester, 'Reveal the coffees');
    expect(find.textContaining('Not finished: Hanna'), findsOneWidget);
    await tap(tester, 'Reveal now');
    expect(find.text('First of two'), findsOneWidget);
  });

  testWidgets('asks before scores are lost by signing out', (tester) async {
    final server = FakeServer();
    final phone = await signedIn(tester, server);
    server.isOnline = false;
    await openScoring(tester);
    await tap(tester, '8');
    await goBack(tester);
    await goBack(tester);
    await tap(tester, 'More');
    await tap(tester, 'Sign out');
    expect(find.textContaining('have not reached the server'), findsOneWidget);
    await tap(tester, 'Go back');
    expect(phone.account.lab, isNotNull);
    phone.account.lab!.dispose();
  });

  testWidgets('a judge sets a table once, with bad internet and a restart', (tester) async {
    final server = FakeServer(isHost: true, role: 'judge');
    final phone = await signedIn(tester, server);
    expect(find.text('Team'), findsNothing);
    await tap(tester, 'New session');
    await tap(tester, 'Set the table');
    expect(find.text('Give coffee 1 a name, or remove it.'), findsOneWidget);
    await type(tester, 'Lot or farm name', 'Uraga');
    await type(tester, 'Origin', 'Guji');
    await tester.ensureVisible(find.text('Natural').first);
    await tester.tap(find.text('Natural').first);
    await type(tester, 'Lot or farm name', 'Bensa', at: 1);
    // The last one: coffee 3.
    await tap(tester, 'Remove');

    // Android closes the app before the table is ready.
    phone.account.lab!.dispose();
    await tester.pumpWidget(const SizedBox());
    await open(tester, phone.openAgain());
    await tap(tester, 'Go on setting the table');
    expect(find.text('Uraga'), findsOneWidget);
    expect(find.text('Coffee 3'), findsNothing);
    await tap(tester, 'Selam');
    await tap(tester, 'Hanna (you)');
    expect(find.textContaining('your own scores will be shown'), findsOneWidget);

    // The server makes the session, but the phone never hears about it.
    server.losesAnswers = true;
    await tap(tester, 'Set the table');
    expect(find.textContaining('Your table is kept on this phone'), findsOneWidget);
    server.losesAnswers = false;
    await tap(tester, 'Set the table');
    expect(server.calls.where((call) => call == 'POST /v1/sessions'), hasLength(2));
    final body = server.made.values.single;
    expect(body['cupperIds'], ['selam', 'hanna']);
    expect(body['protocolId'], 'cva-affective');
    expect(body['coffees'], [
      {'name': 'Uraga', 'origin': 'Guji', 'process': 'natural'},
      {'name': 'Bensa', 'origin': '', 'process': 'washed'},
    ]);

    expect(find.text('On the table'), findsOneWidget);
    await goBack(tester);
    expect(find.text('New session'), findsOneWidget);
  });

  testWidgets('a judge adds a lot without internet and cups it later', (tester) async {
    final server = FakeServer(isHost: true, role: 'judge');
    final phone = await signedIn(tester, server);
    // The team stays on the phone after it was seen once.
    await tap(tester, 'New session');
    await goBack(tester);
    await tap(tester, 'Lots');
    expect(find.text('Kochere Hafursa'), findsOneWidget);
    expect(find.text('88.25'), findsOneWidget);

    server.isOnline = false;
    await tap(tester, 'Add a lot');
    await tap(tester, 'Save the lot');
    expect(find.text('Give the lot a name.'), findsOneWidget);
    await type(tester, 'Name', 'Bensa Bombe');
    await tap(tester, 'Sidama');
    await tap(tester, 'Natural');
    await type(tester, 'Altitude from, in meters', '2100');

    // Android closes the app before the lot is saved.
    phone.account.lab!.dispose();
    await tester.pumpWidget(const SizedBox());
    final again = await open(tester, phone.openAgain());
    await tap(tester, 'Lots');
    await tap(tester, 'Add a lot');
    expect(find.text('Bensa Bombe'), findsOneWidget);
    await tap(tester, 'Save the lot');
    expect(find.textContaining('This lot is kept on your phone'), findsOneWidget);
    expect(find.text('2,100 m'), findsOneWidget);
    expect(again.account.lab!.hasUnsent, isTrue);
    await goBack(tester);
    expect(find.text('Waiting for internet'), findsOneWidget);

    await tap(tester, 'Bensa Bombe');
    // A lot starts with its green beans, but nobody has to wait for them.
    expect(find.text('Grade the green beans'), findsOneWidget);
    await tap(tester, 'Cuppings');
    await tap(tester, 'Cup this lot');
    await tap(tester, 'Selam');
    // The last one: coffee 3.
    await tap(tester, 'Remove');
    await tap(tester, 'Choose from your lots');
    await tap(tester, 'Kochere Hafursa');
    await tap(tester, 'Set the table');
    expect(find.textContaining('has not reached the server yet'), findsOneWidget);

    server.isOnline = true;
    await tap(tester, 'Set the table');
    expect(find.text('On the table'), findsOneWidget);
    final id = server.lots.keys.last;
    expect(server.lots[id], containsPair('region', 'Sidama'));
    expect(server.made.values.single['coffees'], [
      {'lotId': id, 'roastId': null},
      {'lotId': 'a1b2c3', 'roastId': null},
    ]);
    expect(again.account.lab!.hasUnsent, isFalse);
  });

  testWidgets('a judge changes a lot, puts it away and brings it back', (tester) async {
    final server = FakeServer(role: 'admin')..isRevealed = true;
    await signedIn(tester, server);
    await tap(tester, 'Sessions');
    await tap(tester, 'Friday 25 December table');
    await tap(tester, 'See this lot');
    expect(find.text('120 bags, 7,200 kg'), findsOneWidget);
    await tap(tester, 'Cuppings');
    expect(find.text('Arrival sample'), findsOneWidget);
    await tap(tester, 'Overview');

    await tap(tester, 'Change the details');
    await type(tester, 'Bags', '80');
    server.isOnline = false;
    await tap(tester, 'Save the changes');
    expect(find.textContaining('The server did not answer'), findsOneWidget);
    server.isOnline = true;
    await tap(tester, 'Save the changes');
    expect(find.text('80 bags, 4,800 kg'), findsOneWidget);

    await tap(tester, 'Put it away');
    expect(find.text('Start'), findsNothing);
    expect(server.lots['a1b2c3']!['isAway'], isTrue);
    await tap(tester, 'Bring it back');
    expect(find.text('Start'), findsOneWidget);
  });

  const site = 'https://lab.test';
  const card = '$site/sessions/${FakeServer.sessionUuid}/score?coffee=c2';
  const label = '$site/lots/${FakeServer.lotUuid}';

  /// The camera of the phone gives a link to the app that is open already.
  Future<void> scan(WidgetTester tester, String link) async {
    await tester.binding.defaultBinaryMessenger.handlePlatformMessage(
      'flutter/navigation',
      const JSONMethodCodec().encodeMethodCall(
        MethodCall('pushRouteInformation', {'location': link, 'state': null}),
      ),
      (_) {},
    );
    await tester.pumpAndSettle();
  }

  testWidgets('a table card opens that coffee, also when it starts the app', (tester) async {
    final server = FakeServer();
    tester.platformDispatcher.defaultRouteNameTestValue = card;
    addTearDown(tester.platformDispatcher.clearDefaultRouteNameTestValue);
    await signedIn(tester, server);
    expect(find.text('8 left to rate'), findsOneWidget);
    await rateAll(tester, '7');
    expect(server.sheets['c2']!['revision'], isPositive);
    expect(server.sheets['c1']!['revision'], 0);

    // The next card, in the middle of scoring.
    await scan(tester, card.replaceFirst('c2', 'c1'));
    await rateAll(tester, '5');
    expect(server.sheets['c1']!['revision'], isPositive);
    await goBack(tester);
    expect(find.text('On the table'), findsOneWidget);
    await goBack(tester);
    expect(find.textContaining(', Hanna'), findsOneWidget);
  });

  testWidgets('a scan waits until somebody signs in', (tester) async {
    final server = FakeServer(role: 'judge');
    await open(tester, Phone(server));
    await scan(tester, label);
    expect(find.text('Sign in'), findsWidgets);
    await tester.enterText(find.byType(TextField).first, 'hanna@lab.et');
    await tester.enterText(find.byType(TextField).last, 'right password');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(find.text('Hafursa washing station'), findsOneWidget);
  });

  testWidgets('a bag label tells cuppers nothing, and other links do no harm', (tester) async {
    final server = FakeServer();
    await signedIn(tester, server);
    await scan(tester, label);
    expect(find.text('Only judges and admins can open a lot.'), findsOneWidget);
    expect(find.textContaining('Kochere'), findsNothing);
    for (final link in ['$site/lots/new', '$site/team', '$site/sessions/../x', '/']) {
      await scan(tester, link);
      expect(find.textContaining(', Hanna'), findsOneWidget);
    }
    expect(server.calls.where((call) => call.contains('/v1/lots')), isEmpty);
  });

  testWidgets('shares the cards of a table and the labels of a lot', (tester) async {
    final phone = await signedIn(tester, FakeServer(isHost: true, role: 'judge'));
    await tap(tester, 'Friday 25 December table');
    await tap(tester, 'Share the table cards');
    await scan(tester, label);
    await tap(tester, 'Share labels for the bags');
    expect(phone.sharing.shared, [
      'Friday 25 December table cards.pdf %PDF',
      'Kochere Hafursa labels.pdf %PDF',
    ]);
  });

  group('guests and who counts', () {
    testWidgets('a judge makes a link for a guest, and a new one', (tester) async {
      final server = FakeServer(isHost: true, role: 'judge');
      final phone = await signedIn(tester, server);
      await tap(tester, 'Friday 25 December table');
      await tap(tester, 'Guests');
      await tap(tester, 'Make a link');
      expect(find.text('Write the name of the guest.'), findsOneWidget);
      // Without internet nothing is made, and the same guest is sent again later.
      server.isOnline = false;
      await type(tester, 'Name of the guest', 'Liya from Tokyo');
      await tap(tester, 'Make a link');
      expect(server.guests, isEmpty);
      expect(find.byType(Notice), findsOneWidget);
      server.isOnline = true;
      await tap(tester, 'Make a link');
      expect(server.guests.values, ['Liya from Tokyo']);
      await tap(tester, 'Send the link');
      expect(phone.sharing.shared.single, contains('https://lab.test/guest#secret-1'));
      await tap(tester, 'New link');
      await tap(tester, 'Send the link');
      expect(phone.sharing.shared.last, contains('#secret-2'));
      await tap(tester, 'Take off');
      await tap(tester, 'Take off');
      expect(server.guests, isEmpty);
      await goBack(tester);
      expect(find.text('Liya from Tokyo'), findsNothing);
    });

    testWidgets('the host leaves a cupper out for a reason, and counts them again', (tester) async {
      final server = FakeServer(isHost: true, role: 'judge')..guests['g1'] = 'Liya';
      await signedIn(tester, server);
      await tap(tester, 'Friday 25 December table');
      expect(find.text('Guest'), findsOneWidget);
      await tester.ensureVisible(find.text('Leave out').first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Leave out').first);
      await tester.pumpAndSettle();
      await tap(tester, 'Leave out');
      expect(find.text('Write why. Everybody at the table reads it.'), findsOneWidget);
      await type(tester, 'Why?', 'Still in training');
      await tap(tester, 'Leave out');
      expect(server.leftOut, {'hanna': 'Still in training'});
      expect(find.text('Left out by Abdu: Still in training'), findsOneWidget);
      await tap(tester, 'Count again');
      await tap(tester, 'Count again');
      expect(server.leftOut, isEmpty);
    });

    testWidgets('after the reveal everybody reads who is left out', (tester) async {
      final server = FakeServer(isHost: true, role: 'judge')
        ..isRevealed = true
        ..leftOut['hanna'] = 'Still in training';
      await signedIn(tester, server);
      await tap(tester, 'Sessions');
      await tap(tester, 'Friday 25 December table');
      expect(find.textContaining('Hanna is left out by Abdu'), findsOneWidget);
      await tap(tester, 'Count again');
      await tap(tester, 'Count again');
      expect(server.leftOut, isEmpty);
      expect(find.textContaining('is left out by'), findsNothing);
    });

    testWidgets('a judge sends a buyer a link to one coffee, and turns it off', (tester) async {
      final server = FakeServer(role: 'judge')..isRevealed = true;
      final phone = await signedIn(tester, server);
      await tap(tester, 'Sessions');
      await tap(tester, 'Friday 25 December table');
      await tester.ensureVisible(find.text('Link for a buyer').first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Link for a buyer').first);
      await tester.pumpAndSettle();
      expect(find.textContaining('shows no scores'), findsOneWidget);
      // Without internet nothing is made.
      server.isOnline = false;
      await tap(tester, 'Make a link');
      expect(server.shared, isEmpty);
      expect(find.byType(Notice), findsOneWidget);
      server.isOnline = true;
      await tap(tester, 'Make a link');
      expect(server.shared, {'c1'});
      await tap(tester, 'Send the link');
      expect(phone.sharing.shared.single, contains('https://lab.test/report#secret-1'));
      await tap(tester, 'Turn the link off');
      await tap(tester, 'Turn off');
      expect(server.shared, isEmpty);
      expect(find.text('Make a link'), findsOneWidget);
    });

    testWidgets('a cupper gets no link for buyers', (tester) async {
      await signedIn(tester, FakeServer()..isRevealed = true);
      await tap(tester, 'Sessions');
      await tap(tester, 'Friday 25 December table');
      expect(find.text('Link for a buyer'), findsNothing);
    });

    testWidgets('a cupper reads it and cannot change it', (tester) async {
      await signedIn(tester, FakeServer()..leftOut['hanna'] = 'Late');
      await tap(tester, 'Friday 25 December table');
      expect(find.text('Left out by Abdu: Late'), findsOneWidget);
      expect(find.text('Count again'), findsNothing);
      expect(find.text('Guests'), findsNothing);
    });

    testWidgets('fit with the largest letters on a small phone', (tester) async {
      final server = FakeServer(isHost: true, role: 'judge')
        ..guests['g1'] = 'A guest with a very long name from far away'
        ..leftOut['hanna'] = 'A long reason, because she was still in training this week';
      await signedIn(tester, server, textScale: 2);
      tester.view.physicalSize = const Size(320, 640);
      await tester.pumpAndSettle();
      await tap(tester, 'Sessions');
      await tap(tester, 'Friday 25 December table');
      await tap(tester, 'Guests');
      await type(tester, 'Name of the guest', 'Another long guest name');
      await tap(tester, 'Make a link');
      await goBack(tester);
      await tap(tester, 'Count again');
      expect(tester.takeException(), isNull);
    });
  });

  group('the kinds of tables', () {
    testWidgets('a judge sets a double-blind table with a helper', (tester) async {
      final server = FakeServer(isHost: true, role: 'judge');
      await signedIn(tester, server);
      await tap(tester, 'New session');
      await type(tester, 'Lot or farm name', 'Uraga');
      await tap(tester, 'Remove');
      await tap(tester, 'Remove');
      await tap(tester, 'Hanna (you)');
      expect(find.textContaining('your own scores will be shown'), findsOneWidget);
      await tap(tester, 'Double-blind');
      expect(find.textContaining('your own scores will be shown'), findsNothing);
      await tap(tester, 'Set the table');
      expect(find.text('Choose who swaps the tags for the codes.'), findsOneWidget);
      // The first Selam is the helper. The second one could cup.
      await tester.ensureVisible(find.text('Selam').first);
      await tester.tap(find.text('Selam').first);
      await tap(tester, 'Pre-shipment');
      await tap(tester, 'KTR');
      await tap(tester, 'Choose a day');
      await tap(tester, 'OK');
      await tap(tester, 'OK');
      expect(find.text('Start now'), findsOneWidget);
      await tap(tester, 'Set the table');
      final sent = server.made.values.single;
      expect(sent, containsPair('kind', 'double'));
      expect(sent, containsPair('helperId', 'selam'));
      expect(sent, containsPair('category', 'preshipment'));
      expect(sent, containsPair('codes', 'letters'));
      expect(sent['heldAt'], endsWith('Z'));
    });

    testWidgets('its host sees the tags, and no name beside a code', (tester) async {
      await signedIn(tester, FakeServer(isHost: true, role: 'judge')..kind = 'double');
      expect(find.text('Score 2 coffees'), findsNothing);
      await tap(tester, 'Friday 25 December table');
      expect(find.text('Put a tag on each sample'), findsOneWidget);
      expect(find.text('Kochere'), findsOneWidget);
      expect(find.textContaining('Selam puts them on'), findsOneWidget);
      expect(find.text('Swap the tags for the codes'), findsNothing);
    });

    testWidgets('its helper puts the codes on, and never sees a name', (tester) async {
      final server = FakeServer()
        ..kind = 'double'
        ..isHelper = true;
      await signedIn(tester, server);
      await tap(tester, 'Put the codes on');
      expect(find.text('Kochere'), findsNothing);
      server.isOnline = false;
      await tap(tester, 'The codes are on');
      expect(server.isSwapped, isFalse);
      expect(find.text('The codes are on'), findsOneWidget);
      server.isOnline = true;
      await tap(tester, 'The codes are on');
      expect(find.textContaining('The panel can score'), findsOneWidget);
      await goBack(tester);
      expect(find.text('Score 2 coffees'), findsOneWidget);
    });

    testWidgets('an open one shows the names, and only ends', (tester) async {
      final server = FakeServer(isHost: true, role: 'judge')..kind = 'open';
      for (final sheet in server.sheets.values) {
        sheet['total'] = 90.0;
      }
      await signedIn(tester, server);
      await tap(tester, 'Friday 25 December table');
      expect(find.text('Kochere'), findsOneWidget);
      await tap(tester, 'Finish the table');
      await tap(tester, 'Finish it');
      expect(find.textContaining('Everybody knew the names'), findsOneWidget);
    });

    testWidgets('a planned one does not wait today', (tester) async {
      final day = DateTime.now().add(const Duration(days: 7));
      await signedIn(tester, FakeServer()..heldAt = day.toUtc().toIso8601String());
      expect(find.text('Nothing waits for you.'), findsOneWidget);
      expect(find.text('Planned'), findsOneWidget);
    });

    testWidgets('fit with the largest letters on a small phone', (tester) async {
      for (final isHelper in [false, true]) {
        final server = FakeServer(isHost: !isHelper, role: 'judge')
          ..kind = 'double'
          ..isHelper = isHelper;
        await signedIn(tester, server, textScale: 2);
        tester.view.physicalSize = const Size(320, 640);
        await tester.pumpAndSettle();
        await tap(tester, 'Sessions');
        await tap(tester, 'Friday 25 December table');
        await tester.drag(find.byType(ListView).last, const Offset(0, -900));
        await tester.pumpAndSettle();
        await goBack(tester);
        await tap(tester, 'New session');
        await tap(tester, 'Double-blind');
        await tap(tester, 'Competition');
        expect(tester.takeException(), isNull);
      }
    });
  });

  group('the menu and the start screen', () {
    testWidgets('a cupper scores what waits, and finds the results later', (tester) async {
      final server = FakeServer();
      await signedIn(tester, server);
      expect(find.text('Lots'), findsNothing);
      expect(find.text('Score 2 coffees'), findsOneWidget);
      await tap(tester, 'Score 2 coffees');
      expect(find.text('On the table'), findsOneWidget);
      await goBack(tester);
      server.isRevealed = true;
      await tester.fling(find.byType(ListView), const Offset(0, 400), 1000);
      await tester.pumpAndSettle();
      expect(find.text('Nothing waits for you.'), findsOneWidget);
      await tap(tester, 'Uraga');
      expect(find.text('First of two'), findsOneWidget);
    });

    testWidgets('a host reveals from there, and an admin decides', (tester) async {
      final server = FakeServer(isHost: true, role: 'admin');
      for (final sheet in server.sheets.values) {
        sheet['total'] = 90.0;
      }
      await signedIn(tester, server);
      expect(find.text('Reveal the names'), findsOneWidget);
      await tap(tester, 'Decide about Kochere Hafursa');
      expect(find.text('Nobody decided about this lot yet.'), findsOneWidget);
      await goBack(tester);

      // The number of lots for one step opens these lots.
      server.lots['new'] = {...server.lots['a1b2c3']!, 'name': 'Bensa Bombe'};
      await tap(tester, 'To decide');
      expect(find.text('Kochere Hafursa'), findsOneWidget);
      expect(find.text('Bensa Bombe'), findsNothing);
      // The filters slide, so this one may be past the edge of the screen.
      final toCup = find.textContaining('To cup', findRichText: true);
      await tester.ensureVisible(toCup);
      await tester.pumpAndSettle();
      await tester.tap(toCup);
      await tester.pumpAndSettle();
      expect(find.text('No lot waits for this step.'), findsOneWidget);

      // The way back goes to the start screen, and not out of the app.
      await goBack(tester);
      expect(find.textContaining(', Hanna'), findsOneWidget);
    });

    testWidgets('keeps the start screen for when there is no internet', (tester) async {
      final server = FakeServer(role: 'judge');
      final phone = await signedIn(tester, server);
      phone.account.lab!.dispose();
      await tester.pumpWidget(const SizedBox());
      server.isOnline = false;
      await open(tester, phone.openAgain());
      expect(find.textContaining('No connection.'), findsOneWidget);
      expect(find.text('Score 2 coffees'), findsOneWidget);
      expect(find.text('To decide'), findsOneWidget);
    });

    testWidgets('a grading without internet moves the lot to its next step', (tester) async {
      final server = FakeServer(role: 'judge');
      server.lots['b2c3d4'] = {...server.lots['a1b2c3']!, 'name': 'Bensa Bombe'};
      await signedIn(tester, server);
      await tap(tester, 'Lots');
      await tap(tester, 'Bensa Bombe');
      server.isOnline = false;
      await tap(tester, 'Start');
      await tap(tester, 'Save the grading');
      await tap(tester, 'Overview');
      expect(find.text('Roast a sample'), findsOneWidget);
      await goBack(tester);
      await tester.tap(find.textContaining('To roast', findRichText: true));
      await tester.pumpAndSettle();
      expect(find.text('Bensa Bombe'), findsOneWidget);
    });

    testWidgets('finds a table by its name, and shows the open ones', (tester) async {
      await signedIn(tester, FakeServer());
      await tap(tester, 'Sessions');
      await tester.enterText(find.byType(TextField), 'friday');
      await tester.pumpAndSettle();
      expect(find.text('Friday 25 December table'), findsOneWidget);
      await tap(tester, 'Finished');
      expect(find.textContaining('Nothing found for'), findsOneWidget);
      await tap(tester, 'Open');
      expect(find.text('Friday 25 December table'), findsOneWidget);
    });

    testWidgets('fits with the largest letters', (tester) async {
      for (final isRevealed in [false, true]) {
        final server = FakeServer(isHost: true, role: 'admin')..isRevealed = isRevealed;
        await signedIn(tester, server, textScale: 2);
        tester.view.physicalSize = const Size(320, 640);
        await tester.pumpAndSettle();
        for (final place in ['Sessions', 'Lots', 'More', 'Home']) {
          await tap(tester, place);
          await tester.drag(find.byType(ListView), const Offset(0, -900));
          await tester.pumpAndSettle();
        }
        expect(tester.takeException(), isNull);
      }
    });
  });

  testWidgets('cuppers do not see the lots', (tester) async {
    final server = FakeServer()..isRevealed = true;
    await signedIn(tester, server);
    expect(find.text('Lots'), findsNothing);
    await tap(tester, 'Sessions');
    await tap(tester, 'Friday 25 December table');
    expect(find.text('See this lot'), findsNothing);
    expect(server.calls.where((call) => call.contains('/v1/lots')), isEmpty);
  });

  testWidgets('the lots fit with text twice as big', (tester) async {
    final server = FakeServer(role: 'admin');
    await signedIn(tester, server, textScale: 2);
    tester.view.physicalSize = const Size(320, 640);
    await tester.pumpAndSettle();
    await tap(tester, 'Lots');
    await tap(tester, 'Put away');
    await tester.ensureVisible(find.textContaining('In the store', findRichText: true));
    await tester.tap(find.textContaining('In the store', findRichText: true));
    await tester.pumpAndSettle();
    await tap(tester, 'Add a lot');
    await type(tester, 'Name', 'A very long name of a lot from a washing station far away');
    server.isOnline = false;
    await tap(tester, 'Save the lot');
    await tester.drag(find.byType(ListView).last, const Offset(0, -400));
    await tester.pumpAndSettle();
    for (final part in ['Decision', 'ECX grade', 'Sample roasts', 'Green beans', 'Cuppings']) {
      await tap(tester, part);
    }
    await tap(tester, 'Cup this lot');
    expect(find.text('Choose another'), findsOneWidget);
  });

  testWidgets('an admin invites somebody and takes the invite back', (tester) async {
    final server = FakeServer(role: 'admin');
    final phone = await signedIn(tester, server);
    await tap(tester, 'More');
    await tap(tester, 'Team');
    expect(find.text('Selam'), findsOneWidget);
    await type(tester, 'Email', 'hanna@lab.et');
    await tap(tester, 'Make an invite link');
    expect(find.text('This person is already in the team.'), findsOneWidget);
    await type(tester, 'Email', 'new@lab.et');
    await tap(tester, 'Judge: runs sessions');
    await tap(tester, 'Make an invite link');
    expect(server.invites.single['role'], 'judge');
    await tap(tester, 'Send the link');
    expect(phone.sharing.shared.single, contains('https://lab.test/invite#secret-token'));
    await tap(tester, 'Cancel');
    expect(find.text('No open invites.'), findsOneWidget);
    expect(find.text('Send the link'), findsNothing);
  });

  testWidgets('an admin gives a new role and a password link, and removes somebody', (
    tester,
  ) async {
    final server = FakeServer(role: 'admin');
    final phone = await signedIn(tester, server);
    await tap(tester, 'More');
    await tap(tester, 'Team');
    // Nobody can change themselves.
    await tap(tester, 'Admin, you');
    expect(find.text('Your team'), findsOneWidget);
    await tap(tester, 'Selam');

    await tap(tester, 'Save the role');
    expect(server.selamsRole, 'cupper');
    await tap(tester, 'Judge: runs sessions');
    server.isOnline = false;
    await tap(tester, 'Save the role');
    expect(find.textContaining('The server did not answer'), findsOneWidget);
    server.isOnline = true;
    await tap(tester, 'Save the role');
    expect(server.selamsRole, 'judge');
    expect(find.text('Selam is a judge now.'), findsOneWidget);

    await tap(tester, 'Make a new password link');
    await tap(tester, 'Send the link');
    expect(
      phone.sharing.shared.single,
      contains('https://lab.test/new-password#new-password-token'),
    );

    await tap(tester, 'Remove from the team');
    await tap(tester, 'Go back');
    expect(server.selamsRole, 'judge');
    await tap(tester, 'Remove from the team');
    await tap(tester, 'Remove');
    expect(server.selamsRole, isNull);
    expect(find.text('Your team'), findsOneWidget);
    expect(find.text('Selam'), findsNothing);
  });

  testWidgets('says so when somebody else already removed the person', (tester) async {
    final server = FakeServer(role: 'admin');
    await signedIn(tester, server);
    await tap(tester, 'More');
    await tap(tester, 'Team');
    await tap(tester, 'Selam');
    server.selamsRole = null;
    await tap(tester, 'Make a new password link');
    expect(find.text('This person is not in the team any more.'), findsOneWidget);
  });

  testWidgets('shares the report of a coffee', (tester) async {
    final server = FakeServer()..isRevealed = true;
    final phone = await signedIn(tester, server);
    await tap(tester, 'Sessions');
    await tap(tester, 'Friday 25 December table');
    final share = find.text('Share the PDF report').first;
    await tester.ensureVisible(share);
    await tester.pumpAndSettle();
    server.isOnline = false;
    await tester.tap(share);
    await tester.pumpAndSettle();
    expect(find.textContaining('The server did not answer'), findsOneWidget);
    server.isOnline = true;
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    await tester.tap(share);
    await tester.pumpAndSettle();
    expect(phone.sharing.shared, ['Uraga cupping report.pdf %PDF']);
  });

  testWidgets('the host can delete a session that nobody has scored', (tester) async {
    await signedIn(tester, FakeServer(isHost: true, role: 'judge'));
    await tap(tester, 'Friday 25 December table');
    await tap(tester, 'Delete this session');
    await tap(tester, 'Delete it');
    expect(find.text('No table is open. Set one, and the panel can start.'), findsOneWidget);
    await tap(tester, 'Sessions');
    expect(find.text('No sessions yet. Set your first table.'), findsOneWidget);
  });

  testWidgets('setting a table and the team fit with text twice as big', (tester) async {
    final server = FakeServer(role: 'admin');
    await signedIn(tester, server, textScale: 2);
    tester.view.physicalSize = const Size(320, 640);
    await tester.pumpAndSettle();
    await tap(tester, 'New session');
    await tap(tester, 'Add a coffee');
    await tap(tester, 'Selam');
    await goBack(tester);
    await tester.drag(find.byType(ListView), const Offset(0, 900));
    await tester.pumpAndSettle();
    await tap(tester, 'More');
    await tap(tester, 'Team');
    await type(tester, 'Email', 'a.very.long.address.of.somebody@addisexporter.example');
    await tap(tester, 'Make an invite link');
    String? copied;
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (
      call,
    ) async {
      if (call.method == 'Clipboard.setData') copied = (call.arguments as Json)['text'] as String;
      return null;
    });
    await tap(tester, 'Copy the link');
    expect(find.text('Copied'), findsOneWidget);
    expect(copied, 'https://lab.test/invite#secret-token');
    await tap(tester, 'Selam');
    await tap(tester, 'Make a new password link');
    await tap(tester, 'Remove from the team');
    await tap(tester, 'Go back');
  });

  for (final form in ['cva', 'sca']) {
    testWidgets('fits on a small phone with text twice as big, form $form', (tester) async {
      final server = FakeServer(protocol: form == 'cva' ? cva : sca, isHost: true);
      server.sheets['c2']!['total'] = 90.0;
      // An overflow anywhere fails this test.
      await signedIn(tester, server, textScale: 2);
      tester.view.physicalSize = const Size(320, 640);
      await tester.pumpAndSettle();
      await tap(tester, 'Friday 25 December table');
      await tap(tester, 'Score 1 coffee');
      for (final word in ['Berry', 'Blueberry', 'Off notes']) {
        await tap(tester, word);
      }
      await goBack(tester);
      await tap(tester, 'Reveal the coffees');
      await tap(tester, 'Reveal now');
      await tester.scrollUntilVisible(find.textContaining('Abdu set this table'), 300);
    });
  }

  group('the table clock', () {
    late List<String> asked;
    setUp(() {
      asked = [];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
        TableTools.channel,
        (call) async {
          asked.add('${call.method} ${call.arguments ?? ''}'.trim());
          return null;
        },
      );
    });

    testWidgets('leads through a cupping, and rings for the crust', (tester) async {
      final server = FakeServer(isHost: true);
      await signedIn(tester, server);
      await tap(tester, 'Friday 25 December table');
      expect(find.textContaining('Prepare 10 bowls, 5 for each coffee.'), findsOneWidget);
      expect(find.textContaining('You need 1.5 liters'), findsOneWidget);
      await tap(tester, 'Open the clock');
      expect(asked, ['awake true']);
      expect(find.text('Smell the dry coffee'), findsOneWidget);
      // The cuppers look at this screen, so the host's phone hides the names here too.
      expect(find.text('Uraga'), findsNothing);

      await tester.tap(find.text('Water is in').first);
      await tester.pump(const Duration(seconds: 1));
      expect(find.text('Pour 598'), findsOneWidget);
      expect(server.poured.keys, ['c1']);
      await tester.pump(const Duration(seconds: 30));
      await tester.tap(find.text('Water is in'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Then break 390.'), findsOneWidget);
      expect(asked, isNot(contains('chime')));

      await tester.pump(const Duration(seconds: 210));
      expect(find.text('Break 390'), findsOneWidget);
      expect(asked.where((one) => one == 'chime'), hasLength(1));
      await tester.pump(const Duration(seconds: 31));
      expect(find.text('Break 390 and 598'), findsOneWidget);
      expect(asked.where((one) => one == 'chime'), hasLength(2));
      await tester.pump(const Duration(minutes: 3, seconds: 40));
      expect(find.text('Taste 390'), findsOneWidget);
      await tester.pump(const Duration(minutes: 1));
      expect(find.text('Taste 390 and 598'), findsOneWidget);
      expect(asked.where((one) => one == 'chime'), hasLength(3));

      await goBack(tester);
      expect(asked.last, 'awake false');
      expect(find.text('The water is in 2 of 2 coffees.'), findsOneWidget);
    });

    testWidgets('a wrong tap is taken back', (tester) async {
      final server = FakeServer();
      await signedIn(tester, server);
      await tap(tester, 'Friday 25 December table');
      await tap(tester, 'Open the clock');
      await tap(tester, 'Water is in');
      expect(server.poured.keys, ['c2']);
      await tap(tester, 'Wrong tap');
      expect(server.poured, isEmpty);
      expect(find.text('Smell the dry coffee'), findsOneWidget);
    });

    testWidgets('runs without internet, and the server gets the right time later', (tester) async {
      final server = FakeServer();
      await signedIn(tester, server);
      await tap(tester, 'Friday 25 December table');
      await tap(tester, 'Open the clock');
      server.isOnline = false;
      await tester.tap(find.text('Water is in').first);
      final tapped = clock.now();
      await tester.pump(const Duration(seconds: 90));
      expect(find.textContaining('Break in 2:3'), findsOneWidget);
      expect(find.textContaining('No connection.'), findsOneWidget);
      server.isOnline = true;
      await tester.pump(const Duration(seconds: 6));
      await tester.pumpAndSettle();
      expect(find.textContaining('No connection.'), findsNothing);
      expect(server.poured['c1']!.difference(tapped).inSeconds.abs(), lessThan(2));
    });

    testWidgets('tells a cupper on the sheet what to do', (tester) async {
      final server = FakeServer();
      await signedIn(tester, server);
      await openScoring(tester);
      expect(find.text('Smell it dry'), findsOneWidget);
      // Somebody else pours.
      server.poured['c1'] = clock.now();
      await tester.pump(const Duration(seconds: 6));
      await tester.pumpAndSettle();
      expect(find.textContaining('Break in 3:5'), findsOneWidget);
      server.poured['c2'] = server.poured['c1']!.subtract(const Duration(seconds: 200));
      await tester.pump(const Duration(seconds: 50));
      await tester.pumpAndSettle();
      expect(find.text('Break 598 now'), findsOneWidget);
      await tap(tester, 'Break 598 now');
      expect(find.text('Break 598'), findsOneWidget);
    });

    testWidgets('fits with the largest letters', (tester) async {
      final server = FakeServer();
      await signedIn(tester, server, textScale: 2);
      await tap(tester, 'Friday 25 December table');
      await tap(tester, 'Open the clock');
      await tap(tester, 'Water is in');
      await tester.pump(const Duration(minutes: 1));
      expect(tester.takeException(), isNull);
    });

    testWidgets('is not there for a session from before the recipes', (tester) async {
      final server = FakeServer()..recipe = null;
      await signedIn(tester, server);
      await tap(tester, 'Friday 25 December table');
      expect(find.text('Table clock'), findsNothing);
      await tap(tester, 'Score the coffees');
      expect(find.text('Smell it dry'), findsNothing);
    });
  });

  group('grading green beans', () {
    Future<FakeServer> openLot(WidgetTester tester, {double textScale = 1}) async {
      final server = FakeServer(role: 'judge');
      await signedIn(tester, server, textScale: textScale);
      await tap(tester, 'Lots');
      await tap(tester, 'Kochere Hafursa');
      await tap(tester, 'Green beans');
      await tap(tester, 'Grade the green beans');
      return server;
    }

    Future<void> more(WidgetTester tester, String defect, int times) async {
      final button = find.byTooltip('One $defect more');
      await tester.ensureVisible(button);
      await tester.pumpAndSettle();
      for (var i = 0; i < times; i++) {
        await tester.tap(button);
        await tester.pump();
      }
    }

    testWidgets('counts along, and the lot shows what was found', (tester) async {
      final server = await openLot(tester);
      expect(find.text('No defects yet'), findsOneWidget);
      await more(tester, 'shell', 5);
      expect(find.text('Within the SCA limits'), findsOneWidget);
      expect(find.text('1 full, 5 make one'), findsOneWidget);
      await more(tester, 'full black', 1);
      expect(find.text('Over the SCA limits'), findsOneWidget);
      await tap(tester, 'Bluish-green');
      await tap(tester, 'Save the grading');
      expect(find.text('1 full defect of category 1. Not one is allowed.'), findsOneWidget);
      expect(find.textContaining('by Hanna.'), findsOneWidget);
      final green = server.gradings.values.single.single['green'] as Json;
      expect(green['defects'], {'fullBlack': 1, 'shell': 5});
      expect(green['color'], 'bluishGreen');

      await tap(tester, 'Correct it');
      await tester.tap(find.byTooltip('One full black less'));
      await tester.pumpAndSettle();
      expect(find.text('Within the SCA limits'), findsOneWidget);
      await tap(tester, 'Save the grading');
      expect(server.gradings.values.single, hasLength(2));
      expect(find.textContaining('Over the SCA limits: 1 of category 1'), findsOneWidget);
      await goBack(tester);
      expect(find.text('Green beans over the limits'), findsOneWidget);
    });

    testWidgets('keeps a count that is not finished', (tester) async {
      await openLot(tester);
      await more(tester, 'withered', 3);
      await goBack(tester);
      await tap(tester, 'Grade the green beans');
      expect(find.text('3'), findsOneWidget);
      await tap(tester, 'Start again');
      expect(find.text('No defects yet'), findsOneWidget);
      expect(find.text('3'), findsNothing);
    });

    testWidgets('works without internet', (tester) async {
      final server = await openLot(tester);
      server.isOnline = false;
      await more(tester, 'floater', 2);
      await tap(tester, 'Save the grading');
      expect(find.textContaining('This grading is on your phone'), findsOneWidget);
      expect(find.text('Within the SCA limits'), findsOneWidget);
    });

    testWidgets('fits with the largest letters', (tester) async {
      await openLot(tester, textScale: 2);
      await more(tester, 'broken, chipped or cut', 30);
      await tap(tester, 'Save the grading');
      expect(tester.takeException(), isNull);
      expect(find.text('Over the SCA limits'), findsOneWidget);
    });
  });

  group('roasting a sample', () {
    Future<FakeServer> openLot(WidgetTester tester, {double textScale = 1}) async {
      final server = FakeServer(role: 'judge');
      await signedIn(tester, server, textScale: textScale);
      await tap(tester, 'Lots');
      await tap(tester, 'Kochere Hafursa');
      await tap(tester, 'Sample roasts');
      return server;
    }

    testWidgets('the timer writes down the roast, and the color comes later', (tester) async {
      final server = await openLot(tester);
      await tap(tester, 'Roast a sample');
      await tap(tester, 'Beans in');
      await tester.pump(const Duration(minutes: 7, seconds: 40));
      expect(find.text('7:40'), findsOneWidget);
      await tap(tester, 'First crack');
      // Somebody opens another screen, and comes back.
      await goBack(tester);
      await tester.pump(const Duration(minutes: 1));
      await tap(tester, 'Roast a sample');
      await tester.pump(const Duration(seconds: 50));
      await tap(tester, 'Save the roast');
      expect(find.textContaining('The roast is still running.'), findsOneWidget);
      await tap(tester, 'Beans out');
      await tap(tester, 'Save the roast');
      expect(find.text('Still resting'), findsOneWidget);
      final roast = server.roasts['a1b2c3']!.single['roast'] as Json;
      expect(roast['firstCrack'], 460);
      expect(roast['seconds'], inInclusiveRange(570, 573));

      await tap(tester, 'Add the color');
      await type(tester, 'Color (Agtron Gourmet)', '61.5');
      await tap(tester, 'Save the roast');
      expect(server.roasts['a1b2c3'], hasLength(1));
      expect((server.roasts['a1b2c3']!.single['roast'] as Json)['color'], 61.5);
      // On the tab, and above the scale.
      expect(find.text('Color 61.5', findRichText: true), findsNWidgets(2));
      expect(find.textContaining('This is outside the SCA standard.'), findsOneWidget);
    });

    testWidgets('warns when a sample on the new table still has to rest', (tester) async {
      await openLot(tester);
      await tap(tester, 'Roast a sample');
      await tap(tester, 'Save the roast');
      await tap(tester, 'Cuppings');
      await tap(tester, 'Cup this lot');
      expect(find.textContaining('Still resting.', findRichText: true), findsOneWidget);
      await tap(tester, 'It is another roast');
      expect(find.text('The report will not say how it was roasted.'), findsOneWidget);
    });

    testWidgets('fits with the largest letters', (tester) async {
      await openLot(tester, textScale: 2);
      await tap(tester, 'Roast a sample');
      await tap(tester, 'Beans in');
      await tester.pump(const Duration(minutes: 12));
      await tap(tester, 'Beans out');
      await tap(tester, 'Save the roast');
      expect(tester.takeException(), isNull);
      expect(find.text('Still resting'), findsOneWidget);
    });

    testWidgets('the results say what was outside the standard', (tester) async {
      final server = FakeServer()
        ..isRevealed = true
        ..roastOnTable = {
          'id': 'r1',
          'roastedAt': '2026-12-25T04:00:00.000Z',
          'roastedBy': 'Hanna',
          'roast': const Roast(color: 58).toJson(),
        };
      server.poured['c1'] = DateTime.utc(2026, 12, 25, 9);
      await signedIn(tester, server);
      await tap(tester, 'Sessions');
      await tap(tester, 'Friday 25 December table');
      expect(
        find.text('Sample roasted on 25 December 2026, 5 hours before the cupping, color 58.'),
        findsOneWidget,
      );
      expect(
        find.text(
          'Outside the SCA standard: the color was 58, not 63; it rested 5 hours, not 8 to 24.',
        ),
        findsOneWidget,
      );
    });
  });

  group('the ECX grade', () {
    Future<FakeServer> openLot(WidgetTester tester, {double textScale = 1}) async {
      final server = FakeServer(role: 'judge');
      server.gradings['a1b2c3'] = [
        {
          'id': 'g1',
          'gradedAt': '2026-12-25T06:00:00.000Z',
          'gradedBy': 'Hanna',
          'green': const Green(beans: {'fullBlack': 3}, moisture: 11.8).toJson(),
        },
      ];
      await signedIn(tester, server, textScale: textScale);
      await tap(tester, 'Lots');
      await tap(tester, 'Kochere Hafursa');
      await tap(tester, 'ECX grade');
      return server;
    }

    Future<void> choose(WidgetTester tester, String part, String word) async {
      final row = find.ancestor(of: find.text(part), matching: find.byType(Column)).first;
      final step = find.descendant(of: row, matching: find.text(word));
      await tester.ensureVisible(step);
      await tester.pumpAndSettle();
      await tester.tap(step);
      await tester.pumpAndSettle();
    }

    Future<void> rawBeans(WidgetTester tester) async {
      await type(tester, 'Secondary defects (g)', '28');
      await choose(tester, 'Shape and make', 'Good');
      await choose(tester, 'Color', 'Grayish');
      await choose(tester, 'Smell', 'Fairly clean');
    }

    testWidgets('comes from the raw beans today and the cup tomorrow', (tester) async {
      final server = await openLot(tester);
      await tap(tester, 'Work out the ECX grade');
      // The green grading counted the primary defects already.
      expect(find.text('8 of 10 points'), findsOneWidget);
      await rawBeans(tester);
      expect(find.text('8% of the sample, 8 of 10 points'), findsOneWidget);
      await tap(tester, 'Save the sheet');
      expect(find.text('Not complete yet'), findsOneWidget);
      expect(find.text('Still missing: clean cup, acidity, body, flavor.'), findsOneWidget);

      await tap(tester, 'Complete the sheet');
      await choose(tester, 'Clean cup', 'Clean');
      await choose(tester, 'Acidity', 'Medium pointed');
      await choose(tester, 'Body', 'Medium full');
      // Somebody opens another screen, and comes back.
      await goBack(tester);
      await tap(tester, 'Complete the sheet');
      await choose(tester, 'Flavor', 'Fairly good');
      expect(find.text('Grade 2'), findsOneWidget);
      await tap(tester, 'Save the sheet');
      expect(find.text('83 of 100 points'), findsOneWidget);
      expect(
        find.text('The moisture is 11.8%. The ECX allows at most 11.5% for export.'),
        findsOneWidget,
      );
      expect(server.ecx['a1b2c3'], hasLength(2));
      expect((server.ecx['a1b2c3']!.first['sheet'] as Json)['primary'], 3);
    });

    testWidgets('fits with the largest letters', (tester) async {
      await openLot(tester, textScale: 2);
      await tap(tester, 'Work out the ECX grade');
      await rawBeans(tester);
      await tap(tester, 'Save the sheet');
      expect(tester.takeException(), isNull);
      expect(find.text('Complete the sheet'), findsOneWidget);
    });

    testWidgets('an empty sheet is not saved', (tester) async {
      final server = FakeServer(role: 'judge');
      await signedIn(tester, server);
      await tap(tester, 'Lots');
      await tap(tester, 'Kochere Hafursa');
      await tap(tester, 'ECX grade');
      await tap(tester, 'Work out the ECX grade');
      await tap(tester, 'Save the sheet');
      expect(find.text('Nothing is filled in yet.'), findsOneWidget);
      expect(server.ecx, isEmpty);
    });
  });

  group('the decision about a lot', () {
    Future<FakeServer> openLot(
      WidgetTester tester, {
      String role = 'admin',
      double textScale = 1,
    }) async {
      final server = FakeServer(role: role);
      await signedIn(tester, server, textScale: textScale);
      await tap(tester, 'Lots');
      await tap(tester, 'Kochere Hafursa');
      await tap(tester, 'Decision');
      return server;
    }

    testWidgets('needs a choice and a reason, and then stands on the lot', (tester) async {
      final server = await openLot(tester);
      await tap(tester, 'Decide about this lot');
      await tap(tester, 'Save the decision');
      expect(find.text('Choose what happens with this lot.'), findsOneWidget);
      await tap(tester, 'Approve it');
      expect(find.text('You are approving it without: ECX grade, Green beans.'), findsOneWidget);
      await tap(tester, 'Save the decision');
      expect(find.text('Write down why.'), findsOneWidget);
      await type(tester, 'Why?', 'Clean and sweet');
      // Somebody opens another screen, and comes back.
      await goBack(tester);
      await tap(tester, 'Decide about this lot');
      await tap(tester, 'Save the decision');
      // On the tab, and as a stamp.
      expect(find.text('Approved'), findsNWidgets(2));
      expect(find.text('Clean and sweet'), findsOneWidget);
      expect(server.decisions['a1b2c3']!.single['verdict'], 'approved');
      await goBack(tester);
      expect(find.text('Approved'), findsOneWidget);
    });

    testWidgets('says what is new since then, also without internet', (tester) async {
      final server = await openLot(tester);
      server.isOnline = false;
      await tap(tester, 'Decide about this lot');
      await tap(tester, 'Reject it');
      await type(tester, 'Why?', 'Mold');
      await tap(tester, 'Save the decision');
      expect(find.text('Rejected'), findsNWidgets(2));
      expect(find.textContaining('This decision is on your phone'), findsOneWidget);
      expect(find.textContaining('New since this decision'), findsNothing);
      await tap(tester, 'Green beans');
      await tap(tester, 'Grade the green beans');
      await tap(tester, 'Save the grading');
      await tap(tester, 'Decision');
      expect(find.text('New since this decision: Green beans.'), findsOneWidget);
    });

    testWidgets('is only for an admin', (tester) async {
      await openLot(tester, role: 'judge');
      expect(find.textContaining('An admin does that.'), findsOneWidget);
      expect(find.text('Decide about this lot'), findsNothing);
    });

    testWidgets('fits with the largest letters', (tester) async {
      await openLot(tester, textScale: 2);
      await tap(tester, 'Decide about this lot');
      await tap(tester, 'Put it on hold');
      await type(tester, 'Why?', 'Sort it again');
      await tap(tester, 'Save the decision');
      expect(tester.takeException(), isNull);
      expect(find.text('On hold'), findsNWidgets(2));
    });
  });

  group('describing the coffees', () {
    Finder slider() => find.byType(Slider);
    Future<void> slide(WidgetTester tester, int strength) async {
      await tester.ensureVisible(slider());
      await tester.pumpAndSettle();
      final box = tester.getRect(slider());
      // The line begins and ends inside the widget, by the size of its shadow.
      const edge = 26.0;
      final x = box.left + edge + (box.width - 2 * edge) * strength / 15;
      await tester.tapAt(Offset(x, box.center.dy));
      await tester.pumpAndSettle();
    }

    /// The flavor notes further down have some of the same words.
    Future<void> word(WidgetTester tester, String text) async {
      final found = find.descendant(of: find.byType(DescribingWords), matching: find.text(text));
      await tester.ensureVisible(found);
      await tester.pumpAndSettle();
      await tester.tap(found);
      await tester.pumpAndSettle();
    }

    testWidgets('asks how strong and how good, and keeps both without internet', (tester) async {
      final server = FakeServer()..describes = true;
      final phone = await signedIn(tester, server);
      await openScoring(tester);
      server.isOnline = false;
      expect(find.text('Touch the line'), findsOneWidget);
      // The quality first: it waits for the strength.
      await tap(tester, '7');
      expect(find.text('How strong is it?'), findsOneWidget);
      await slide(tester, 0);
      expect(find.text('0, low'), findsOneWidget);
      for (final (part, strength) in [
        ('Aroma', 9),
        ('Flavor', 11),
        ('Aftertaste', 8),
        ('Acidity', 13),
        ('Sweetness', 7),
        ('Mouthfeel', 6),
      ]) {
        await tap(tester, part);
        await slide(tester, strength);
        expect(find.textContaining('$strength, '), findsOneWidget);
        if (part == 'Flavor') {
          await word(tester, 'Sweet');
          await word(tester, 'Sour');
          // A third one is not possible.
          await word(tester, 'Bitter');
        }
        if (part == 'Mouthfeel') await word(tester, 'Smooth');
        await tester.ensureVisible(find.text('7').last);
        await tester.tap(find.text('7').last);
        await tester.pumpAndSettle();
      }
      expect(slider(), findsNothing);
      await tap(tester, '8');
      expect(find.text('No connection. Kept on this phone.'), findsOneWidget);
      phone.account.lab!.dispose();
      await tester.pumpWidget(const SizedBox());

      // Android closed the app, and the internet is back.
      server.isOnline = true;
      final again = phone.openAgain();
      // It opens at the table again.
      await open(tester, again);
      await tester.pump(const Duration(seconds: 1));
      final saved = server.sheets.values.firstWhere((sheet) => sheet['sheet'] != null);
      expect(saved['description'], {
        'strengths': {
          'fragrance': 0,
          'aroma': 9,
          'flavor': 11,
          'aftertaste': 8,
          'acidity': 13,
          'sweetness': 7,
          'mouthfeel': 6,
        },
        'tastes': ['sweet', 'sour'],
        'feels': ['smooth'],
      });
      again.account.lab!.dispose();
    });

    testWidgets('is not there at other tables, and nothing about it is sent', (tester) async {
      final server = FakeServer();
      final phone = await signedIn(tester, server);
      await openScoring(tester);
      expect(slider(), findsNothing);
      await tap(tester, '7');
      await tester.pump(const Duration(seconds: 1));
      final saved = server.sheets.values.firstWhere((sheet) => sheet['sheet'] != null);
      expect(saved['description'], isNull);
      phone.account.lab!.dispose();
    });

    testWidgets('fits with the largest letters, also in the results', (tester) async {
      final server = FakeServer()..describes = true;
      final phone = await signedIn(tester, server, textScale: 2);
      await openScoring(tester);
      await tap(tester, 'Flavor');
      await slide(tester, 12);
      expect(tester.takeException(), isNull);
      await goBack(tester);
      await goBack(tester);
      server
        ..isRevealed = true
        ..described = {
          'cuppers': 2,
          'strengths': {'acidity': 12.5, 'sweetness': 7},
          'tastes': [
            {'id': 'sweet', 'count': 2},
          ],
          'feels': <Json>[],
        };
      await tap(tester, 'Sessions');
      await tap(tester, 'Friday 25 December table');
      await tester.pump(const Duration(seconds: 1));
      await tester.pumpAndSettle();
      expect(find.text('How strong it is'), findsOneWidget);
      expect(find.text('Tastes sweet.'), findsOneWidget);
      expect(tester.takeException(), isNull);
      phone.account.lab!.dispose();
    });
  });
}
