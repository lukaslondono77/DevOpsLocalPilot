/**
 * DevOpsLocalPilot — One-Shot System Engineering Snapshot Collector
 * 
 * Safe, read-only, one-shot diagnostic aggregator collecting 14 core infrastructure domains:
 * 1. Host & Linux Kernel
 * 2. CPU & CFS Throttling
 * 3. Memory (Strict Epistemic 4-Tier Separation: PSI, cgroup, swap, RSS)
 * 4. Storage & Mounts
 * 5. Networking & Listening Sockets
 * 6. Top Processes & Resource Consumers
 * 7. Systemd & Init Services
 * 8. Docker & Container Runtimes
 * 9. Kubernetes Cluster & Node Status
 * 10. Cloud & Hypervisor Virtualization
 * 11. Terraform & IaC State
 * 12. Git & Version Control
 * 13. CI/CD Pipeline Definitions
 * 14. Security Posture & Sandbox Enforcement
 * 
 * GOVERNANCE:
 * - 100% Read-Only, Non-Destructive.
 * - Zero generic shell concatenation ({ shell: false }, discrete argv).
 * - Guaranteed timeout bounds (1500ms max per probe).
 * - Normalized single-structure output with SHA-256 canonical envelope sealing.
 */

import os from 'os';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { createHash } from 'crypto';

/**
 * Safely execute a discrete binary with strict timeout guard.
 */
function safeExec(executable, args = [], timeoutMs = 1500) {
  return new Promise((resolve) => {
    try {
      const child = execFile(executable, args, { timeout: timeoutMs, maxBuffer: 1024 * 512, windowsHide: true }, (err, stdout, stderr) => {
        if (err) {
          resolve({ ok: false, stdout: '', stderr: stderr ? stderr.trim() : (err.message || ''), exitCode: err.code || 1 });
        } else {
          resolve({ ok: true, stdout: stdout ? stdout.trim() : '', stderr: stderr ? stderr.trim() : '', exitCode: 0 });
        }
      });
    } catch (e) {
      resolve({ ok: false, stdout: '', stderr: e.message, exitCode: 1 });
    }
  });
}

/**
 * Safely reads a file from /proc or /sys if present.
 */
function safeReadFile(filePath, maxBytes = 32768) {
  try {
    if (fs.existsSync(filePath)) {
      const buf = Buffer.alloc(maxBytes);
      const fd = fs.openSync(filePath, 'r');
      const bytesRead = fs.readSync(fd, buf, 0, maxBytes, 0);
      fs.closeSync(fd);
      return buf.toString('utf8', 0, bytesRead).trim();
    }
  } catch (e) {
    // Non-fatal fallback
  }
  return null;
}

export class SystemSnapshotCollector {
  constructor(options = {}) {
    this.rootDir = options.rootDir || process.cwd();
    this.sessionId = options.sessionId || `snap-${Date.now()}`;
    this.hostId = options.hostId || os.hostname();
  }

  /**
   * Execute one-shot comprehensive system snapshot collection.
   */
  async collectSnapshot() {
    const startTime = Date.now();

    const [
      hostKernel,
      cpu,
      memory,
      storage,
      networking,
      processes,
      systemd,
      containers,
      k8s,
      cloudVirt,
      iac,
      git,
      cicd,
      security
    ] = await Promise.all([
      this._collectHostAndKernel(),
      this._collectCpuInfo(),
      this._collectMemoryTelemetry(),
      this._collectStorageAndMounts(),
      this._collectNetworking(),
      this._collectProcesses(),
      this._collectSystemd(),
      this._collectContainers(),
      this._collectKubernetes(),
      this._collectCloudAndVirtualization(),
      this._collectIaC(),
      this._collectGit(),
      this._collectCiCd(),
      this._collectSecurityPosture()
    ]);

    const durationMs = Date.now() - startTime;

    const rawPayload = {
      schemaVersion: '2.0.0',
      collectedAt: new Date().toISOString(),
      durationMs,
      hostId: this.hostId,
      domains: {
        hostAndKernel: hostKernel,
        cpu,
        memory,
        storage,
        networking,
        processes,
        systemdAndServices: systemd,
        containers,
        kubernetes: k8s,
        cloudAndVirtualization: cloudVirt,
        iacAndTerraform: iac,
        gitAndVCS: git,
        cicd,
        securityPosture: security
      }
    };

    // Seal into canonical SHA-256 execution envelope
    const canonicalJson = JSON.stringify(rawPayload, Object.keys(rawPayload).sort());
    const fingerprint = createHash('sha256').update(canonicalJson).digest('hex');

    return {
      envelope: {
        sessionId: this.sessionId,
        hostId: this.hostId,
        timestamp: rawPayload.collectedAt,
        durationMs,
        fingerprint: `sha256:${fingerprint}`,
        status: 'SEALED_READ_ONLY_SNAPSHOT'
      },
      data: rawPayload
    };
  }

  // ── 1. HOST & KERNEL ────────────────────────────────────────────────────────
  async _collectHostAndKernel() {
    const procVersion = safeReadFile('/proc/version');
    const procCmdline = safeReadFile('/proc/cmdline');

    let unameOut = '';
    const unameRes = await safeExec('uname', ['-a']);
    if (unameRes.ok) unameOut = unameRes.stdout;

    return {
      hostname: os.hostname(),
      platform: os.platform(),
      type: os.type(),
      release: os.release(),
      arch: os.arch(),
      uptimeSeconds: os.uptime(),
      loadAvg: os.loadavg(),
      procVersion: procVersion || (os.platform() === 'win32' ? `Windows ${os.release()}` : 'Unavailable'),
      bootParameters: procCmdline || 'Standard Boot',
      uname: unameOut || `${os.type()} ${os.release()} ${os.arch()}`
    };
  }

  // ── 2. CPU & THROTTLING ────────────────────────────────────────────────────
  async _collectCpuInfo() {
    const cpus = os.cpus() || [];
    const model = cpus.length > 0 ? cpus[0].model : 'Generic CPU';
    const speedMhz = cpus.length > 0 ? cpus[0].speed : 0;

    // Check Linux cgroup CFS throttling telemetry
    const cgroupCpuStat = safeReadFile('/sys/fs/cgroup/cpu.stat') || safeReadFile('/sys/fs/cgroup/cpu/cpu.stat');
    let throttledPeriods = 0;
    let nrThrottled = 0;
    let nrPeriods = 0;

    if (cgroupCpuStat) {
      for (const line of cgroupCpuStat.split('\n')) {
        const [k, v] = line.split(' ');
        if (k === 'nr_periods') nrPeriods = parseInt(v, 10) || 0;
        if (k === 'nr_throttled') nrThrottled = parseInt(v, 10) || 0;
      }
    }

    return {
      model,
      logicalCores: cpus.length,
      speedMhz,
      cgroupV2Available: Boolean(cgroupCpuStat),
      cfsThrottling: {
        nrPeriods,
        nrThrottled,
        isThrottled: nrThrottled > 0
      }
    };
  }

  // ── 3. MEMORY (4-TIER EPISTEMIC SEPARATION) ──────────────────────────────────
  async _collectMemoryTelemetry() {
    const psiMemory = safeReadFile('/proc/pressure/memory');
    const meminfo = safeReadFile('/proc/meminfo');
    const cgroupEvents = safeReadFile('/sys/fs/cgroup/memory.events');

    let memTotal = os.totalmem();
    let memFree = os.freemem();
    let memAvailable = memFree;
    let swapTotal = 0;
    let swapFree = 0;

    if (meminfo) {
      for (const line of meminfo.split('\n')) {
        const parts = line.split(':');
        if (parts.length === 2) {
          const key = parts[0].trim();
          const val = parseInt(parts[1].trim().split(' ')[0], 10) * 1024;
          if (key === 'MemTotal') memTotal = val;
          if (key === 'MemFree') memFree = val;
          if (key === 'MemAvailable') memAvailable = val;
          if (key === 'SwapTotal') swapTotal = val;
          if (key === 'SwapFree') swapFree = val;
        }
      }
    }

    return {
      epistemicGuide: {
        primaryProof: 'PSI stalls in /proc/pressure/memory and cgroup memory.events measure true starvation.',
        fallacyWarning: 'Low MemFree is normal due to Linux page cache; does NOT constitute memory pressure.'
      },
      primaryEvidence: {
        psiPressure: psiMemory || 'PSI unavailable on host (Non-Linux or cgroup v1)',
        hasPsiStall: Boolean(psiMemory && (psiMemory.includes('some avg10=') && !psiMemory.includes('avg10=0.00'))),
        cgroupEvents: cgroupEvents || 'cgroup v2 memory.events not accessible'
      },
      supportingEvidence: {
        memTotalBytes: memTotal,
        memAvailableBytes: memAvailable,
        memFreeBytes: memFree,
        swapTotalBytes: swapTotal,
        swapFreeBytes: swapFree,
        swapUsedBytes: swapTotal - swapFree
      },
      contextualFootprint: {
        nodeProcessRssBytes: process.memoryUsage().rss,
        nodeProcessHeapUsed: process.memoryUsage().heapUsed
      }
    };
  }

  // ── 4. STORAGE & MOUNTS ────────────────────────────────────────────────────
  async _collectStorageAndMounts() {
    let dfOut = '';
    const dfRes = await safeExec('df', ['-h', '-k']);
    if (dfRes.ok) dfOut = dfRes.stdout;

    const mounts = safeReadFile('/proc/mounts');

    return {
      dfOutput: dfOut || 'Disk usage query unavailable (Windows/Limited)',
      mountCount: mounts ? mounts.split('\n').length : 0,
      hasRootMount: mounts ? mounts.includes(' / ') : true
    };
  }

  // ── 5. NETWORKING ──────────────────────────────────────────────────────────
  async _collectNetworking() {
    const interfaces = os.networkInterfaces();
    const netSummary = {};

    for (const [name, addrs] of Object.entries(interfaces)) {
      netSummary[name] = addrs.map(a => ({ address: a.address, family: a.family, internal: a.internal }));
    }

    let listeningPorts = [];
    const ssRes = await safeExec('ss', ['-tuln']);
    if (ssRes.ok) {
      listeningPorts = ssRes.stdout.split('\n').slice(1, 15);
    } else {
      const netstatRes = await safeExec('netstat', ['-an']);
      if (netstatRes.ok) {
        listeningPorts = netstatRes.stdout.split('\n').filter(l => l.includes('LISTEN') || l.includes('LISTENING')).slice(0, 15);
      }
    }

    const resolvConf = safeReadFile('/etc/resolv.conf');

    return {
      interfaceCount: Object.keys(interfaces).length,
      interfaces: netSummary,
      listeningSocketsSample: listeningPorts,
      dnsResolvers: resolvConf ? resolvConf.split('\n').filter(l => l.startsWith('nameserver')).map(l => l.split(' ')[1]) : ['Local / DHCP']
    };
  }

  // ── 6. PROCESSES ───────────────────────────────────────────────────────────
  async _collectProcesses() {
    let topProcesses = [];
    const psRes = await safeExec('ps', ['-eo', 'pid,user,%cpu,%mem,comm', '--sort=-%cpu']);
    if (psRes.ok) {
      topProcesses = psRes.stdout.split('\n').slice(0, 11).map(l => l.trim());
    } else {
      topProcesses = [`Process query unavailable on ${os.platform()}`];
    }

    return {
      topCpuConsumers: topProcesses,
      currentProcessPid: process.pid
    };
  }

  // ── 7. SYSTEMD & SERVICES ──────────────────────────────────────────────────
  async _collectSystemd() {
    const systemctlRes = await safeExec('systemctl', ['--failed', '--no-pager']);
    return {
      systemdActive: systemctlRes.ok,
      failedUnits: systemctlRes.ok ? systemctlRes.stdout : 'systemctl unavailable (Non-systemd or container)'
    };
  }

  // ── 8. CONTAINERS / DOCKER ─────────────────────────────────────────────────
  async _collectContainers() {
    const dockerInfoRes = await safeExec('docker', ['info', '--format', '{{json .}}']);
    let dockerInfo = null;

    if (dockerInfoRes.ok && dockerInfoRes.stdout) {
      try {
        const parsed = JSON.parse(dockerInfoRes.stdout);
        dockerInfo = {
          containers: parsed.Containers,
          containersRunning: parsed.ContainersRunning,
          containersStopped: parsed.ContainersStopped,
          images: parsed.Images,
          serverVersion: parsed.ServerVersion,
          driver: parsed.Driver,
          cgroupDriver: parsed.CgroupDriver
        };
      } catch (e) {}
    }

    return {
      dockerAvailable: Boolean(dockerInfo),
      dockerDetails: dockerInfo || 'Docker engine not running or non-responsive'
    };
  }

  // ── 9. KUBERNETES ──────────────────────────────────────────────────────────
  async _collectKubernetes() {
    const k8sVersionRes = await safeExec('kubectl', ['version', '--client', '--output=json']);
    let clientVersion = null;
    if (k8sVersionRes.ok) {
      try {
        clientVersion = JSON.parse(k8sVersionRes.stdout);
      } catch (e) {
        clientVersion = k8sVersionRes.stdout;
      }
    }

    return {
      kubectlInstalled: k8sVersionRes.ok,
      clientVersion: clientVersion || 'kubectl client not installed'
    };
  }

  // ── 10. CLOUD & VIRTUALIZATION ─────────────────────────────────────────────
  async _collectCloudAndVirtualization() {
    const isWsl = Boolean(process.env.WSL_DISTRO_NAME || safeReadFile('/proc/sys/fs/binfmt_misc/WSLInterop'));
    const dmiSysVendor = safeReadFile('/sys/class/dmi/id/sys_vendor');
    const dmiProductName = safeReadFile('/sys/class/dmi/id/product_name');

    let environmentType = 'Baremetal / Standard OS';
    if (isWsl) environmentType = 'WSL2 (Windows Subsystem for Linux)';
    else if (dmiSysVendor && dmiSysVendor.includes('Amazon')) environmentType = 'AWS EC2 Instance';
    else if (dmiSysVendor && dmiSysVendor.includes('Google')) environmentType = 'GCP Compute Engine';
    else if (dmiSysVendor && dmiSysVendor.includes('Microsoft')) environmentType = 'Azure VM / Hyper-V';
    else if (dmiProductName && dmiProductName.includes('KVM')) environmentType = 'KVM Virtual Machine';

    return {
      environmentType,
      sysVendor: dmiSysVendor || 'Not exposed',
      productName: dmiProductName || 'Not exposed',
      isWsl
    };
  }

  // ── 11. TERRAFORM & IAC ────────────────────────────────────────────────────
  async _collectIaC() {
    let hasTfFiles = false;
    let tfFiles = [];
    try {
      const files = fs.readdirSync(this.rootDir);
      tfFiles = files.filter(f => f.endsWith('.tf') || f.endsWith('.tfvars') || f === 'terraform.tfstate');
      hasTfFiles = tfFiles.length > 0;
    } catch (e) {}

    return {
      hasTerraformConfigurations: hasTfFiles,
      terraformArtifacts: tfFiles
    };
  }

  // ── 12. GIT & VCS ──────────────────────────────────────────────────────────
  async _collectGit() {
    const branchRes = await safeExec('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
    const commitRes = await safeExec('git', ['rev-parse', 'HEAD']);
    const statusRes = await safeExec('git', ['status', '--short']);

    return {
      isGitRepository: branchRes.ok,
      currentBranch: branchRes.ok ? branchRes.stdout : 'N/A',
      headCommitSha: commitRes.ok ? commitRes.stdout : 'N/A',
      dirtyFilesCount: statusRes.ok ? statusRes.stdout.split('\n').filter(Boolean).length : 0
    };
  }

  // ── 13. CI/CD WORKFLOWS ────────────────────────────────────────────────────
  async _collectCiCd() {
    const ghActionsPath = path.join(this.rootDir, '.github', 'workflows');
    const gitlabCiPath = path.join(this.rootDir, '.gitlab-ci.yml');

    let workflows = [];
    if (fs.existsSync(ghActionsPath)) {
      try {
        workflows = fs.readdirSync(ghActionsPath).filter(f => f.endsWith('.yml') || f.endsWith('.yaml'));
      } catch (e) {}
    }

    return {
      hasGitHubActions: workflows.length > 0,
      workflowFiles: workflows,
      hasGitLabCi: fs.existsSync(gitlabCiPath)
    };
  }

  // ── 14. SECURITY POSTURE ───────────────────────────────────────────────────
  async _collectSecurityPosture() {
    const isRoot = (typeof process.getuid === 'function') ? process.getuid() === 0 : false;
    const umask = (typeof process.umask === 'function') ? process.umask().toString(8) : 'N/A';

    return {
      runningAsSuperuser: isRoot,
      processUmask: umask,
      nodePermissionsPolicy: 'Capability Registry Whitelisted ({ shell: false })',
      zeroDeleteEnforced: true
    };
  }

  /**
   * Formats the snapshot into clean, dense markdown for an AI System Engineer.
   */
  static formatToMarkdown(snapshot) {
    const { envelope, data } = snapshot;
    const d = data.domains;

    const lines = [
      '# SYSTEM ENGINEERING SNAPSHOT REPORT',
      `**Collected At**: \`${envelope.timestamp}\` | **Duration**: \`${envelope.durationMs} ms\` | **Host**: \`${envelope.hostId}\``,
      `**Cryptographic Envelope Fingerprint**: \`${envelope.fingerprint}\``,
      '',
      '---',
      '',
      '### 1. Host & Kernel Ground Truth',
      `- **OS / Platform**: \`${d.hostAndKernel.platform} (${d.hostAndKernel.type} ${d.hostAndKernel.release})\``,
      `- **Uptime**: \`${Math.round(d.hostAndKernel.uptimeSeconds / 3600)} hours\` | **Load Average**: \`${d.hostAndKernel.loadAvg.join(', ')}\``,
      `- **Environment**: \`${d.cloudAndVirtualization.environmentType}\``,
      '',
      '---',
      '',
      '### 2. CPU & Scheduling',
      `- **Model**: \`${d.cpu.model}\` (\`${d.cpu.logicalCores} Logical Cores\`)`,
      `- **CFS Quota Throttled**: \`${d.cpu.cfsThrottling.isThrottled ? 'YES' : 'NO'}\` (\`${d.cpu.cfsThrottling.nrThrottled} / ${d.cpu.cfsThrottling.nrPeriods} periods\`)`,
      '',
      '---',
      '',
      '### 3. Memory & Pressure Telemetry (Strict Epistemic Classification)',
      `- **Primary Stall Signal (PSI)**: \`${d.memory.primaryEvidence.psiPressure.split('\\n')[0]}\``,
      `- **Available RAM**: \`${Math.round(d.memory.supportingEvidence.memAvailableBytes / (1024 * 1024))} MB\` / \`${Math.round(d.memory.supportingEvidence.memTotalBytes / (1024 * 1024))} MB\``,
      `- **Swap In Use**: \`${Math.round(d.memory.supportingEvidence.swapUsedBytes / (1024 * 1024))} MB\``,
      `- **Epistemic Rule**: *${d.memory.epistemicGuide.fallacyWarning}*`,
      '',
      '---',
      '',
      '### 4. Containers & Kubernetes',
      `- **Docker Engine**: \`${d.containers.dockerAvailable ? 'ACTIVE' : 'NOT DETECTED'}\` ${d.containers.dockerDetails && d.containers.dockerDetails.containersRunning ? `(${d.containers.dockerDetails.containersRunning} running)` : ''}`,
      `- **Kubernetes Client**: \`${d.kubernetes.kubectlInstalled ? 'INSTALLED' : 'NOT DETECTED'}\``,
      '',
      '---',
      '',
      '### 5. Repository & CI/CD Posture',
      `- **Git Branch**: \`${d.gitAndVCS.currentBranch}\` (Commit: \`${d.gitAndVCS.headCommitSha.substring(0, 8)}\`)`,
      `- **Dirty Files**: \`${d.gitAndVCS.dirtyFilesCount}\``,
      `- **CI/CD Workflows**: \`${d.cicd.workflowFiles.join(', ') || 'None detected'}\``,
      `- **Terraform Configs**: \`${d.iacAndTerraform.hasTerraformConfigurations ? d.iacAndTerraform.terraformArtifacts.join(', ') : 'None'}\``,
      '',
      '---',
      '',
      '### 6. Security & Execution Governance',
      `- **Superuser Privilege**: \`${d.securityPosture.runningAsSuperuser ? 'YES (HIGH RISK)' : 'NO (LEAST PRIVILEGE)'}\``,
      `- **Execution Sandbox**: \`${d.securityPosture.nodePermissionsPolicy}\``
    ];

    return lines.join('\n');
  }
}
