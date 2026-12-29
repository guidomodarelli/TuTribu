---
trigger: always_on
---

# Crítica de interfaz

<!-- rule id=ui-critique/review-before-delivery -->
- Antes de entregar cualquier cambio que afecte lo que se ve o cómo se usa una interfaz, el coordinador ejecuta Impeccable critique.
  - Usá la skill `impeccable` del cliente activo. Si falta y tenés permiso, copiá solo su directorio completo desde [Impeccable 4.13.22](https://github.com/pbakaus/impeccable/tree/98b3a9d307d5e2477bac5fba66b557c8728bf3ad) fuera del repo, sin reemplazar instalaciones existentes. Para Codex copiá `.agents/skills/impeccable` a `$CODEX_HOME/skills/impeccable` (por defecto `~/.codex/skills/impeccable`). Para Claude Code copiá `.claude/skills/impeccable` a `~/.claude/skills/impeccable`. Leé `SKILL.md` y verificá que `scripts/impeccable critique-storage slug pantalla` devuelva `pantalla` (en Windows usá `impeccable.cmd`).
  - En Claude Code y Codex convocá a `ui-critic` para la primera lectura independiente. Dale la tarea, la versión exacta y acceso al recorrido, sin opiniones, puntajes ni resultados automáticos. Si sus herramientas lo requieren, pasale la rúbrica y capturas o grabaciones sin anotaciones. Preservá la privacidad y los permisos del proyecto.
  - En paralelo, encargá a otro agente independiente el detector de Impeccable y la prueba en navegador de esa misma versión. Sin delegación recursiva. En interfaces nativas aplicá la revisión de diseño que indica Impeccable para esa plataforma.
  - Solo después de la primera lectura pasá al mismo crítico la evidencia técnica y luego los argumentos del autor para la síntesis final. Corregí los defectos comprobados y repetí las pruebas afectadas sobre la versión final.
  - Si el rol no carga, declaralo y aplicá directamente [.agents/agents/ui-critic.md](../agents/ui-critic.md). Si falta la skill, la delegación o el acceso, informá la limitación, hacé las verificaciones posibles y dejá pendiente lo que no se pudo comprobar.
