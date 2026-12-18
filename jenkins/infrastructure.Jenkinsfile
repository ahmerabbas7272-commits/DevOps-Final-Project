// Manages the servers: Ansible re-applies the configuration of every tool on the main server,
// Terraform creates the EC2 worker instances, and Ansible joins them to the cluster.
// The parameters are defined with the job, in ansible/roles/jenkins/templates/jenkins.yaml.j2.
pipeline {
  agent any

  options { timeout(time: 45, unit: 'MINUTES') }

  environment {
    TF_PLUGIN_CACHE_DIR = '/var/lib/jenkins/terraform'
    TF_IN_AUTOMATION = '1'
    KUBECONFIG = '/var/lib/jenkins/.kube/config'
  }

  stages {
    stage('Ansible: configure this server') {
      steps { sh 'sudo /usr/local/sbin/susms-provision' }
    }

    stage('Check AWS access') {
      steps {
        script {
          env.AWS_READY = sh(returnStatus: true, script: '''
            . jenkins/aws-metadata.sh
            [ -n "$(metadata iam/security-credentials/)" ]
          ''') == 0 ? 'true' : 'false'
          if (env.AWS_READY == 'false') echo 'No IAM role is attached to this server, so Terraform cannot manage EC2. Skipping the worker stages.'
        }
      }
    }

    stage('Terraform: EC2 workers') {
      when { environment name: 'AWS_READY', value: 'true' }
      steps {
        sh '''
          . jenkins/aws-metadata.sh
          export TF_VAR_control_instance_id=$(metadata instance-id) TF_VAR_region=$(metadata placement/region)
          export TF_VAR_ssh_public_key="$(cat ~/.ssh/id_ed25519.pub)" TF_VAR_worker_count=$WORKERS
          cd terraform/aws
          terraform init -input=false -backend-config=path=/var/lib/jenkins/terraform-aws.tfstate
          terraform plan -input=false -out=workers.tfplan
          if [ "$APPLY" = true ]; then
            terraform apply -input=false workers.tfplan
            terraform output -json worker_ips > worker_ips.json
            # Forget the nodes whose instances were just removed.
            kubectl get nodes -l '!node-role.kubernetes.io/control-plane' -o json |
              jq -r --slurpfile keep worker_ips.json '.items[] | (.status.addresses[] | select(.type == "InternalIP").address) as $ip | select($keep[0] | index($ip) == null) | .metadata.name' |
              xargs -r kubectl delete node
          fi
        '''
      }
    }

    stage('Ansible: join workers') {
      when { expression { env.AWS_READY == 'true' && params.APPLY && params.WORKERS != '0' } }
      steps {
        sh '''
          . jenkins/aws-metadata.sh
          {
            echo '[workers]'
            jq -r '.[] + " ansible_user=ubuntu"' terraform/aws/worker_ips.json
            echo '[workers:vars]'
            echo "control_ip=$(metadata local-ipv4)"
            echo "ansible_ssh_common_args='-o StrictHostKeyChecking=accept-new'"
          } > ansible/workers.ini
          cd ansible && ansible-playbook -i workers.ini workers.yml
          kubectl get nodes -o wide
        '''
      }
    }
  }
}
