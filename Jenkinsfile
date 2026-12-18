// Every push to main is tested, scanned, built, deployed and checked in a real browser.
pipeline {
  agent any

  options {
    buildDiscarder(logRotator(numToKeepStr: '15', artifactNumToKeepStr: '5'))
    timeout(time: 60, unit: 'MINUTES')
    skipStagesAfterUnstable()
  }

  environment {
    REGISTRY = 'localhost:5001'
    TAG = "${env.GIT_COMMIT.take(8)}"
    TF_PLUGIN_CACHE_DIR = '/var/lib/jenkins/terraform'
    TF_IN_AUTOMATION = '1'
    KUBECONFIG = '/var/lib/jenkins/.kube/config'
  }

  stages {
    stage('Check disk space') {
      steps {
        sh '''
          free=$(df --output=avail -BM / | tail -1 | tr -dc 0-9)
          echo "$free MB free"
          # Below this, a build could fill the disk and Kubernetes would stop the live site.
          [ "$free" -ge 3000 ] || { echo 'Not enough disk space for a safe build'; exit 1; }
        '''
      }
    }

    stage('Validate configuration') {
      steps {
        sh '''
          rm -rf reports && mkdir -p reports/backend reports/frontend reports/trivy
          terraform fmt -check -recursive terraform
          for stack in platform aws; do
            terraform -chdir=terraform/$stack init -backend=false -input=false >/dev/null
            terraform -chdir=terraform/$stack validate
          done
          for part in database migrate app monitoring; do
            kubectl kustomize k8s/$part | kubectl apply --dry-run=client --validate=strict -f -
          done
          cd ansible
          ansible-playbook --syntax-check site.yml deploy.yml verify.yml workers.yml
        '''
      }
    }

    stage('Test') {
      parallel {
        stage('Backend') {
          steps {
            sh '''
              compose="docker compose -f docker-compose.test.yml"
              name=susms-backend-tests
              docker rm -f $name >/dev/null 2>&1 || true
              trap 'docker cp $name:/app/reports/. reports/backend/ || true; docker rm -f $name || true; $compose down -v' EXIT
              $compose run --build --name $name backend-tests npx vitest run --coverage --coverage.reportsDirectory=reports \
                --reporter=default --reporter=junit --outputFile.junit=reports/junit.xml
            '''
          }
        }
        stage('Frontend') {
          steps {
            sh '''
              name=susms-frontend-tests
              docker rm -f $name >/dev/null 2>&1 || true
              docker build --target build -t susms-frontend-build frontend
              trap 'docker cp $name:/app/reports/. reports/frontend/ || true; docker rm -f $name || true' EXIT
              docker run --name $name susms-frontend-build npx vitest run --coverage --coverage.reportsDirectory=reports \
                --reporter=default --reporter=junit --outputFile.junit=reports/junit.xml
            '''
          }
        }
      }
      post {
        always { junit 'reports/backend/junit.xml, reports/frontend/junit.xml' }
      }
    }

    stage('SonarQube quality gate') {
      steps {
        withCredentials([string(credentialsId: 'sonar-token', variable: 'SONAR_TOKEN')]) {
          sh '''
            # Coverage paths are relative to each part. SonarQube wants them relative to the repository.
            sed -i 's#^SF:#SF:backend/#' reports/backend/lcov.info
            sed -i 's#^SF:#SF:frontend/#' reports/frontend/lcov.info
            docker run --rm --network host -u "$(id -u):$(id -g)" -e SONAR_TOKEN \
              -e SONAR_HOST_URL=http://localhost:9000/sonarqube -e SONAR_USER_HOME=/tmp/sonar \
              -v "$WORKSPACE:/usr/src" sonarsource/sonar-scanner-cli:12.5.0.4351_8.5.0 \
              -Dsonar.working.directory=.scannerwork -Dsonar.qualitygate.wait=true -Dsonar.qualitygate.timeout=600
          '''
        }
      }
    }

    stage('Build images') {
      steps {
        sh '''
          docker build --pull --target runtime -t $REGISTRY/susms-backend:$TAG backend
          docker build --pull --target migrate -t $REGISTRY/susms-migrate:$TAG backend
          docker build --pull -t $REGISTRY/susms-frontend:$TAG frontend
        '''
      }
    }

    stage('Trivy security scan') {
      steps {
        sh '''
          trivy() {
            docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v /var/lib/jenkins/trivy-cache:/root/.cache/trivy \
              -v "$WORKSPACE:/src" -w /src aquasec/trivy:0.77.0 "$@"
          }
          trivy fs --scanners vuln,secret,misconfig --severity HIGH,CRITICAL --skip-dirs reports -o reports/trivy/repository.txt .
          for image in backend migrate frontend; do
            trivy image --severity HIGH,CRITICAL --ignore-unfixed -o reports/trivy/$image.txt $REGISTRY/susms-$image:$TAG
          done
          cat reports/trivy/*.txt

          # The gate: no leaked secrets, and no critical hole that already has a fix in what we ship.
          trivy fs --quiet --scanners secret --exit-code 1 --skip-dirs reports .
          for image in backend frontend; do
            trivy image --quiet --scanners vuln --severity CRITICAL --ignore-unfixed --exit-code 1 $REGISTRY/susms-$image:$TAG
          done
        '''
      }
    }

    stage('Push images') {
      steps {
        sh 'for image in backend migrate frontend; do docker push -q $REGISTRY/susms-$image:$TAG; done'
      }
    }

    stage('Terraform: cluster resources') {
      steps {
        sh '''
          cd terraform/platform
          terraform init -input=false
          terraform apply -input=false -auto-approve
        '''
      }
    }

    stage('Ansible: deploy to Kubernetes') {
      steps {
        script { env.DEPLOYED = 'true' }
        sh 'cd ansible && ansible-playbook deploy.yml -e image_tag=$TAG -e public_url=$PUBLIC_URL'
      }
    }

    stage('Playwright browser tests') {
      steps {
        sh '''
          rm -rf e2e/results e2e/playwright-report e2e/test-results
          name=susms-e2e
          docker rm -f $name >/dev/null 2>&1 || true
          docker build -t $name e2e
          trap 'for d in results playwright-report test-results; do docker cp $name:/e2e/$d e2e/ || true; done; docker rm -f $name' EXIT
          docker run --name $name --network host --ipc host -e CI=1 -e BASE_URL=http://localhost $name
        '''
      }
      post {
        always {
          junit 'e2e/results/junit.xml'
          archiveArtifacts artifacts: 'e2e/playwright-report/**, e2e/test-results/**', allowEmptyArchive: true
        }
      }
    }

    stage('Verify Prometheus and Grafana') {
      steps {
        sh 'cd ansible && ansible-playbook verify.yml && kubectl get pods -A -o wide'
      }
    }
  }

  post {
    always { archiveArtifacts artifacts: 'reports/**', allowEmptyArchive: true }
    unsuccessful {
      script {
        if (env.DEPLOYED == 'true') {
          // Back to the last release that passed. The very first release has nothing to go back to.
          sh '''
            good=$(cat /var/lib/jenkins/last-good-release 2>/dev/null || true)
            [ -n "$good" ] || exit 0
            kubectl -n susms set image deployment/backend backend=$REGISTRY/susms-backend:$good
            kubectl -n susms set image deployment/frontend frontend=$REGISTRY/susms-frontend:$good
          '''
        }
      }
    }
    success {
      sh '''
        previous=$(cat /var/lib/jenkins/last-good-release 2>/dev/null || true)
        echo $TAG > /var/lib/jenkins/last-good-release
        bash jenkins/prune-registry.sh $TAG $previous
      '''
    }
    cleanup {
      // The registry keeps this release and the one before it. These are only local copies and old build layers.
      sh '''
        for image in backend migrate frontend; do docker rmi $REGISTRY/susms-$image:$TAG 2>/dev/null || true; done
        docker image prune -f >/dev/null
        docker builder prune -f --keep-storage 4GB >/dev/null 2>&1 || true
      '''
    }
  }
}
