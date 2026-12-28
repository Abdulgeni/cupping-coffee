/// The way of a lot through the lab, with the same rules as `packages/contracts/src/steps.ts`.
/// `steps.json` over there checks both.
enum Step {
  grade('Green beans', 'Grade the green beans', 'To grade'),
  roast('Sample roast', 'Roast a sample', 'To roast'),
  cup('Blind cupping', 'Cup it blind', 'To cup'),
  decide('Decision', 'Decide about it', 'To decide'),
  done('Decided', '', 'Decided');

  const Step(this.title, this.todo, this.list);

  final String title;
  final String todo;

  /// The name of the lots that wait for it.
  final String list;

  /// The ones that a lot goes through.
  static const way = [grade, roast, cup, decide];
}

enum StepMark { done, next, open }

final class Progress {
  const Progress({
    required this.isGraded,
    required this.isRoasted,
    required this.isCupped,
    required this.verdict,
  });

  final bool isGraded;
  final bool isRoasted;

  /// Only a revealed table with a blind score counts. An open table must stay a secret.
  final bool isCupped;

  /// The newest decision. Null when nobody decided.
  final String? verdict;

  /// What the lot waits for.
  Step get step {
    if (verdict == 'approved' || verdict == 'rejected') return Step.done;
    // Somebody already cupped it, so a missing roast or grading does not hold it back.
    if (isCupped) return Step.decide;
    if (!isGraded) return Step.grade;
    return isRoasted ? Step.cup : Step.roast;
  }

  StepMark markOf(Step one) {
    final isDone = switch (one) {
      Step.grade => isGraded,
      Step.roast => isRoasted,
      Step.cup => isCupped,
      Step.decide || Step.done => step == Step.done,
    };
    return isDone
        ? StepMark.done
        : one == step
        ? StepMark.next
        : StepMark.open;
  }
}
