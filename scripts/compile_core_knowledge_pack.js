/**
 * DevOpsLocalPilot v2.0 — Official Core Knowledge Pack Compiler
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { compileKnowledgePackage } from '../knowledge/knowledge_pack_compiler.js';

const coreKnowledgeItems = [
  {
    id: 'K8S-CIS-1.1',
    title: 'Kubernetes Pod Security CIS Standard',
    category: 'CONTAINER_SECURITY',
    text: 'Kubernetes CIS Hardening: All production pods must specify securityContext with runAsNonRoot: true, allowPrivilegeEscalation: false, and drop ALL capabilities except required ones. HostPath volume mounts are strictly forbidden.',
    rules: ['CIS_K8S_RUN_AS_NON_ROOT', 'CIS_K8S_NO_PRIVILEGE_ESCALATION', 'CIS_K8S_NO_HOSTPATH']
  },
  {
    id: 'AWS-IAM-EKS',
    title: 'AWS IAM EKS Role Trust Policy Standard',
    category: 'AWS_SECURITY',
    text: 'AWS IAM Architecture: The service principal for EKS cluster service roles must be specified as eks.amazonaws.com (domain name format), never an IAM ARN or wildcards. S3 buckets must enforce AES256 or aws:kms server-side encryption.',
    rules: ['AWS_IAM_EKS_PRINCIPAL_DOMAIN', 'AWS_S3_ENFORCE_SSE']
  },
  {
    id: 'TERRAFORM-RDS-FINOPS',
    title: 'Terraform AWS RDS Autoscaling & Encryption Standard',
    category: 'TERRAFORM_FINOPS',
    text: 'Terraform AWS RDS: Production aws_db_instance blocks must specify storage_encrypted = true with a valid kms_key_id, multi_az = true, and enable storage autoscaling via max_allocated_storage.',
    rules: ['TF_RDS_STORAGE_ENCRYPTED', 'TF_RDS_MULTI_AZ', 'TF_RDS_AUTOSCALING']
  },
  {
    id: 'DOCKER-HARDENING',
    title: 'Production Dockerfile Hardening Standard',
    category: 'DOCKER_SECURITY',
    text: 'Dockerfile Standards: Production images must define USER 10001 (non-root UID), avoid curl/wget in runtime stage, use multi-stage builds, and avoid storing secrets in ENV or ARG directives.',
    rules: ['DOCKER_NON_ROOT_USER', 'DOCKER_MULTI_STAGE', 'DOCKER_NO_ENV_SECRETS']
  }
];

const targetPath = path.join(process.cwd(), 'knowledge', 'core_knowledge.dlpkg');
const keyPath = path.join(process.cwd(), 'knowledge', 'core_knowledge.dlkey');

const masterKey = crypto.randomBytes(32).toString('hex');

const result = compileKnowledgePackage({
  packageId: 'devopslocalpilot-core-standards',
  title: 'DevOpsLocalPilot Built-in Core Engineering Knowledge Pack',
  version: '2.0.0',
  items: coreKnowledgeItems,
  encryptionKey: masterKey,
  outputPath: targetPath
});

fs.writeFileSync(keyPath, JSON.stringify({ packageId: result.packageId, key: masterKey }), 'utf8');

console.log('✅ Successfully compiled official knowledge pack: ' + targetPath);
console.log('   Chunks: ' + result.chunkCount + ' | Size: ' + result.rawBytes + ' bytes | Signature: ' + result.signature.slice(0, 16) + '...');
