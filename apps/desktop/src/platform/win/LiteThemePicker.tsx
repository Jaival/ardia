import { useSyncExternalStore } from "react";
import { Box } from "../../../../browser/src/components/ui";
import { useTheme } from "../../../../browser/src/components/ui/theme";
import { Anchor, FormField } from "../../../../browser/src/components/settings/Form";
import { MiniWindow } from "../../../../browser/src/components/settings/MiniWindow";
import { PictureChoice } from "../../../../browser/src/components/settings/PictureChoice";
import { chooseLiteTheme, currentLiteTheme, LITE_THEMES, subscribeLiteTheme, type LiteThemeName } from "./liteTheme";

const NAMES = Object.keys(LITE_THEMES) as LiteThemeName[];

function ThemeChoice({ name, selected }: { name: LiteThemeName; selected: boolean }) {
  const dark = useTheme().dark;
  const roles = LITE_THEMES[name].theme[dark ? "dark" : "light"];
  return (
    <PictureChoice title={LITE_THEMES[name].title} selected={selected} onPress={() => chooseLiteTheme(name)} size="m">
      <MiniWindow layout="side" field="side" accentBar={0} look={{ window: roles.popoverFill, bar: roles.control, page: roles.field, field: roles.urlPill, accent: roles.accent }} />
    </PictureChoice>
  );
}

export function LiteThemePicker() {
  const current = useSyncExternalStore(subscribeLiteTheme, currentLiteTheme);
  return (
    <Anchor shape="card">
      <FormField label="Style">
        <Box row gap="xl">
          {NAMES.map((name) => (
            <ThemeChoice key={name} name={name} selected={current === name} />
          ))}
        </Box>
      </FormField>
    </Anchor>
  );
}
