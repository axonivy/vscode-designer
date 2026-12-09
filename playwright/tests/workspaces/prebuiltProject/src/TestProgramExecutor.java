import ch.ivyteam.ivy.process.program.activity.ProgramExecutor;

import ch.ivyteam.ivy.process.program.activity.AbortableExecution;
import ch.ivyteam.ivy.process.program.activity.ProgramExecutor;
import ch.ivyteam.ivy.process.program.ui.ProgramEditorUi;
import ch.ivyteam.ivy.process.program.ui.ProgramUiBuilder;

public class TestProgramExecutor implements ProgramExecutor, ProgramEditorUi {

  @Override
  public AbortableExecution newExecution() {
    return context -> {};
  }

  @Override
  public void editor(ProgramUiBuilder ui) {
    ui.scriptField(Config.DUMMYINPUT)
      .label("Dummy Test Run Action")
      .action("ivyProjects.addNewProject")
        .extension("Dummy Extension")
        .label("Dummy Test Run Action Button")
        .create()
      .create();
  }

  private static interface Config {
    String DUMMYINPUT = "dummyInput";
  }
}
