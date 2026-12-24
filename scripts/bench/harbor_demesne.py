"""Demesne as a Harbor agent, for Terminal-Bench and other Harbor datasets.

Build first (from the repository root):
    bun run build:daemon
    bun build scripts/bench/run-task.ts --compile --outfile dist/demesne-bench

Run (Codex plan):
    DEMESNE_BENCH_CODEX_VAULT=~/.demesne/auth/codex.json PYTHONPATH=scripts/bench \
    harbor run -p <tasks> -a harbor_demesne:Demesne -m codex/gpt-6.1-sol

The daemon, its image runtime and the runner are copied into the task's
container; nothing is downloaded there. See docs/benchmarks.md.
"""

import os
import shlex
from pathlib import Path

from harbor.agents.installed.base import BaseInstalledAgent, with_prompt_template
from harbor.environments.base import BaseEnvironment
from harbor.models.agent.context import AgentContext

ROOT = Path(__file__).resolve().parents[2]
DIST = Path(os.environ.get("DEMESNE_BENCH_DIST", ROOT / "dist"))


class Demesne(BaseInstalledAgent):
    @staticmethod
    def name() -> str:
        return "demesne"

    def get_version_command(self) -> str | None:
        return None

    async def install(self, environment: BaseEnvironment) -> None:
        await environment.exec(command="mkdir -p /opt/demesne", user="root")
        await environment.upload_file(DIST / "demesned", "/opt/demesne/demesned")
        await environment.upload_file(DIST / "demesne-bench", "/opt/demesne/demesne-bench")
        if (DIST / "node_modules").is_dir():
            await environment.upload_dir(DIST / "node_modules", "/opt/demesne/node_modules")
        await environment.exec(command="chmod 755 /opt/demesne/demesned /opt/demesne/demesne-bench", user="root")

    async def configure(self, environment: BaseEnvironment) -> None:
        vault = os.environ.get("DEMESNE_BENCH_CODEX_VAULT")
        if vault:
            await self._upload_config_text(
                environment, content=Path(vault).expanduser().read_text(),
                remote_path="/opt/demesne/codex.json", filename="codex.json",
            )

    def populate_context_post_run(self, context: AgentContext) -> None:
        pass

    @with_prompt_template
    async def run(self, instruction: str, environment: BaseEnvironment, context: AgentContext) -> None:
        if not self.model_name:
            raise ValueError("Pass a model with -m, such as codex/gpt-6.1-sol")
        env = {"DEMESNE_BENCH_MODEL": self.model_name, "DEMESNE_BENCH_LOGS": "/logs/agent"}
        for name in ("DEMESNE_BENCH_URL", "DEMESNE_BENCH_KEY", "DEMESNE_BENCH_CONTEXT", "DEMESNE_BENCH_OUTPUT", "DEMESNE_BENCH_MINUTES"):
            if os.environ.get(name):
                env[name] = os.environ[name]
        if os.environ.get("DEMESNE_BENCH_CODEX_VAULT"):
            env["DEMESNE_BENCH_CODEX_VAULT"] = "/opt/demesne/codex.json"
            env.setdefault("DEMESNE_BENCH_CONTEXT", "272000")
        await environment.exec(command="mkdir -p /logs/agent", user="root")
        await self._upload_config_text(
            environment, content=instruction, remote_path="/logs/agent/instruction.md", filename="instruction.md",
        )
        await self.exec_as_agent(
            environment,
            command="/opt/demesne/demesne-bench /logs/agent/instruction.md 2>&1 | tee /logs/agent/demesne.txt",
            env=env,
        )
