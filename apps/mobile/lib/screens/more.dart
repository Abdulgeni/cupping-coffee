import 'package:flutter/material.dart';

import '../app.dart';
import '../core/lab.dart';
import '../core/version.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/controls.dart';
import '../widgets/photo_header.dart';
import '../widgets/rows.dart';
import 'team.dart';

/// Who is signed in, the team, and the way out.
class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key, required this.lab, required this.show});

  final Lab lab;
  final Future<void> Function(Widget screen) show;

  Future<void> _signOut(BuildContext context) async {
    final account = AppScope.of(context).account;
    if (!lab.hasUnsent) return account.signOut();
    await confirm(
      context,
      question: 'Sign out?',
      details:
          'Some scores or lots on this phone have not reached the server yet. They will be lost.',
      action: 'Sign out and lose them',
      run: () async {
        await account.signOut();
        return null;
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final member = lab.member;
    return ListView(
      padding: EdgeInsets.zero,
      children: [
        const PhotoHeader.cup(title: 'More'),
        Padding(
          padding: const EdgeInsets.fromLTRB(gap, 14, gap, 36),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(member.name, style: title(26)),
              const SizedBox(height: 6),
              Text(member.email, style: quiet),
              Text(roles[member.role] ?? member.role, style: quiet),
              const SizedBox(height: 24),
              if (member.isAdmin)
                LineRow(
                  icon: Icons.group_outlined,
                  title: 'Team',
                  text: 'Invite people and change their roles',
                  onTap: () => show(TeamScreen(lab: lab)),
                ),
              Container(
                padding: const EdgeInsets.symmetric(vertical: 18),
                decoration: const BoxDecoration(
                  border: Border.symmetric(horizontal: BorderSide(color: Palette.line)),
                ),
                child: const Text(
                  'The panel agreement, the comparison of lots, the files for Excel, and the forms '
                  'and standards are on the website.',
                  style: quiet,
                ),
              ),
              const SizedBox(height: 28),
              OutlineButton('Sign out', onPressed: () => _signOut(context)),
              const SizedBox(height: 20),
              const Text('Version $appVersion', textAlign: TextAlign.center, style: quiet),
            ],
          ),
        ),
      ],
    );
  }
}
